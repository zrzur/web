// The audio thread (AudioWorkletGlobalScope) has no TextDecoder or
// TextEncoder; the WebAssembly glue (df.js) needs them for error messages
// only. Imported before df.js, so they exist when it runs.
const scope = globalThis;
if (typeof scope.TextDecoder === "undefined") {
  scope.TextDecoder = class {
    decode(bytes) {
      if (!bytes) return "";
      let out = "";
      for (let i = 0; i < bytes.length; i++) out += String.fromCharCode(bytes[i]);
      try {
        return decodeURIComponent(escape(out));
      } catch {
        return out;
      }
    }
  };
}
if (typeof scope.TextEncoder === "undefined") {
  scope.TextEncoder = class {
    encode(text = "") {
      const s = unescape(encodeURIComponent(String(text)));
      const bytes = new Uint8Array(s.length);
      for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
      return bytes;
    }
    encodeInto(text, view) {
      const bytes = this.encode(text);
      const n = Math.min(bytes.length, view.length);
      view.set(bytes.subarray(0, n));
      return { read: text.length, written: n };
    }
  };
}
