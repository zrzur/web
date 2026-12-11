import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createPasskey,
  fromBase64Url,
  getPasskeyAssertion,
  toBase64Url,
} from "./passkeys";

const bytes = (...values: number[]) => new Uint8Array(values);

function fakeApi(answers: Record<string, unknown>) {
  const calls: { path: string; body?: unknown; init?: unknown }[] = [];
  return {
    calls,
    post: vi.fn(async (path: string, body?: unknown, init?: unknown) => {
      calls.push({ path, body, init });
      return answers[path];
    }),
  };
}

function stubCredentials(credentials: Partial<CredentialsContainer>) {
  vi.stubGlobal("navigator", { credentials });
}

afterEach(() => vi.unstubAllGlobals());

describe("base64url", () => {
  it("round-trips without padding or + and /", () => {
    const data = bytes(0xfb, 0xff, 0xbf, 0x00, 0x01);
    const text = toBase64Url(data);
    expect(text).toBe("-_-_AAE");
    expect(fromBase64Url(text)).toEqual(data);
    expect(fromBase64Url(`${text}=`)).toEqual(data);
  });
});

describe("getPasskeyAssertion", () => {
  it("signs the server's challenge and sends what the server checks", async () => {
    const api = fakeApi({
      "/auth/passkey/challenge": { challenge: "AQID", rp_id: "localhost" },
    });
    const get = vi.fn(async () => ({
      rawId: bytes(9, 9).buffer,
      response: {
        clientDataJSON: bytes(1).buffer,
        authenticatorData: bytes(2).buffer,
        signature: bytes(3).buffer,
      },
    }));
    stubCredentials({ get } as never);

    const assertion = await getPasskeyAssertion(api as never);
    const options = (
      get.mock.calls[0] as unknown as [CredentialRequestOptions]
    )[0].publicKey!;
    expect(new Uint8Array(options.challenge as Uint8Array)).toEqual(
      bytes(1, 2, 3),
    );
    expect(options.rpId).toBe("localhost");
    expect(options.userVerification).toBe("required");
    expect(assertion).toEqual({
      id: "CQk",
      client_data_json: "AQ",
      authenticator_data: "Ag",
      signature: "Aw",
    });
  });

  it("calls a closed dialog a cancel", async () => {
    const api = fakeApi({
      "/auth/passkey/challenge": { challenge: "AQID", rp_id: "localhost" },
    });
    stubCredentials({
      get: vi.fn(async () => {
        throw new DOMException("closed", "NotAllowedError");
      }),
    } as never);
    await expect(getPasskeyAssertion(api as never)).rejects.toBe(
      "PasskeyCancelled",
    );
  });
});

describe("createPasskey", () => {
  it("asks with the ticket, only for ES256, and sends the new key", async () => {
    const api = fakeApi({
      "/auth/passkey/register/challenge": {
        challenge: "AQID",
        rp_id: "localhost",
        user: { id: "MDFIWA", name: "someone@zrzur.test" },
        exclude: ["CQk"],
      },
    });
    const create = vi.fn(async () => ({
      rawId: bytes(7).buffer,
      response: {
        clientDataJSON: bytes(4).buffer,
        getAuthenticatorData: () => bytes(5).buffer,
      },
    }));
    stubCredentials({ create } as never);

    await createPasskey(api as never, "ticket-1", "Laptop");

    expect(api.calls[0].init).toEqual({
      headers: { "X-MFA-Ticket": "ticket-1" },
    });
    const options = (
      create.mock.calls[0] as unknown as [CredentialCreationOptions]
    )[0].publicKey!;
    expect(options.pubKeyCredParams).toEqual([{ type: "public-key", alg: -7 }]);
    expect(options.authenticatorSelection?.userVerification).toBe("required");
    expect(options.excludeCredentials).toHaveLength(1);
    expect(api.calls[1]).toEqual({
      path: "/auth/passkey/register",
      body: {
        name: "Laptop",
        client_data_json: "BA",
        authenticator_data: "BQ",
      },
      init: undefined,
    });
  });

  it("tells a device that already has a passkey here", async () => {
    const api = fakeApi({
      "/auth/passkey/register/challenge": {
        challenge: "AQID",
        rp_id: "localhost",
        user: { id: "MDFIWA", name: "a" },
      },
    });
    stubCredentials({
      create: vi.fn(async () => {
        throw new DOMException("exists", "InvalidStateError");
      }),
    } as never);
    await expect(createPasskey(api as never, "t", "Phone")).rejects.toBe(
      "PasskeyExists",
    );
    expect(api.calls).toHaveLength(1);
  });
});
