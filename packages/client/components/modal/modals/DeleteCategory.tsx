import { Trans } from "@lingui/solid/macro";
import { useMutation } from "@tanstack/solid-query";

import { Dialog, DialogProps } from "@revolt/ui";
import { useModals } from "..";
import { Modals } from "../types";

/**
 * Modal to delete a category
 */
export function DeleteCategoryModal(
  props: DialogProps & Modals & { type: "delete_category" },
) {
  const { showError } = useModals();

  const deleteCategory = useMutation(() => ({
    mutationFn: () =>
      props.server.edit({
        categories: (props.server.categories ?? []).filter(
          (c) => c.id !== props.categoryId,
        ),
      }),
    onSuccess: () => props.onDeleted?.(),
    onError: showError,
  }));

  return (
    <Dialog
      tone="danger"
      size="sm"
      show={props.show}
      onClose={props.onClose}
      title={<Trans>Delete category</Trans>}
      actions={[
        { text: <Trans>Cancel</Trans>, variant: "text" },
        {
          icon: "trash",
          text: <Trans>Delete</Trans>,
          variant: "destructive",
          onClick: deleteCategory.mutateAsync,
        },
      ]}
      isDisabled={deleteCategory.isPending}
    >
      <Trans>
        Its channels stay, and the same people keep seeing them. Once the
        category is deleted, there's no going back.
      </Trans>
    </Dialog>
  );
}
