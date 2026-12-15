import { $, escapeHtml } from "../core/utils.js";

export function openDialog(title, description, formMarkup, onSubmit) {
    $("#dialog-content").innerHTML = `
        <div class="dialog-head">
            <div>
                <h2>${title}</h2>
                <p>${description}</p>
            </div>
            <button
                class="close-button"
                type="button"
                data-action="close-dialog"
                aria-label="Fechar"
            >×</button>
        </div>
        ${formMarkup}
    `;

    const form = $("#dialog-content form");

    if (form) {
        form.noValidate = true;

        form.addEventListener("submit", (event) => {
            event.preventDefault();
            event.stopPropagation();

            const submit = form.querySelector('button[type="submit"]')
                || $("#model-submit", form);

            void onSubmit(form, submit);
            return false;
        });
    }

    $("#management-dialog").showModal();
}

export function closeDialog() {
    $("#management-dialog").close();
    $("#dialog-content").innerHTML = "";
}


export function confirmDialog({
    title,
    description,
    confirmText = "Confirmar",
    cancelText = "Cancelar",
    danger = true,
}) {
    return new Promise((resolve) => {
        const dialog = $("#management-dialog");
        const content = $("#dialog-content");

        content.innerHTML = `
            <div class="confirmation-content">
                <div class="confirmation-icon ${danger ? "danger" : ""}">
                    !
                </div>

                <div class="confirmation-text">
                    <h2>${escapeHtml(title)}</h2>
                    <p>${escapeHtml(description)}</p>
                </div>
            </div>

            <div class="dialog-footer">
                <button
                    type="button"
                    class="button"
                    data-confirm-cancel
                >
                    ${escapeHtml(cancelText)}
                </button>

                <button
                    type="button"
                    class="button ${danger ? "danger-solid" : "primary"}"
                    data-confirm-accept
                >
                    ${escapeHtml(confirmText)}
                </button>
            </div>
        `;

        const cancelar = content.querySelector("[data-confirm-cancel]");
        const confirmar = content.querySelector("[data-confirm-accept]");

        let resolvido = false;

        function finalizar(resultado) {
            if (resolvido) return;

            resolvido = true;

            dialog.removeEventListener("cancel", aoCancelar);

            if (dialog.open) {
                dialog.close();
            }

            content.innerHTML = "";

            resolve(resultado);
        }

        function aoCancelar() {
            finalizar(false);
        }

        cancelar.addEventListener("click", () => finalizar(false));
        confirmar.addEventListener("click", () => finalizar(true));

        dialog.addEventListener("cancel", aoCancelar);

        dialog.showModal();
    });
}
