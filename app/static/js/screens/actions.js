async function copiarTexto(texto) {
    // Tenta utilizar a Clipboard API
    try {
        if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(texto);
            return true;
        }
    } catch (error) {
        console.warn("Áreade transferência indisponível:", error);
    }

    // Alternativa para contextos HTTP
    try {
        const textarea = document.createElement("textarea");

        textarea.value = texto;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        textarea.style.pointerEvents = "none";

        document.body.appendChild(textarea);

        textarea.focus();
        textarea.select();

        const sucesso = document.execCommand("copy");

        textarea.remove();

        return sucesso;
    } catch (error) {
        console.error("Erro ao copiar texto:", error);
        return false;
    }
}

export function criarModuloAcoes({
    state,
    api,
    $,
    formatNumber,
    showToast,
    showError,
    handleAuthError,
    handleDatabaseError,
    closeDialog,
    confirmDialog,
    loadDashboard,
    loadApplications,
    loadKeys,
    loadModels,
    loadCollections,
    loadInfrastructure,
    loadView,
    openApplicationForm,
    openKeyForm,
    openModelForm,
    openCollectionForm,
}) {
    async function onAction(action, button) {
        const id = button.dataset.id;

        if (action === "close-dialog") closeDialog();
        if (action === "refresh-dashboard") await loadDashboard();
        if (action === "new-application") openApplicationForm();

        if (action === "new-key") {
            const carregou = await loadApplications();
            if (!carregou) return;
            openKeyForm();
        }

        if (action === "new-model") openModelForm();

        if (action === "edit-application") {
            openApplicationForm(state.applications.find((item) => item.id === id));
        }

        if (action === "application-details") {
            state.selectedApplicationId = id;
            await loadView("application-details");
        }

        if (action === "back-applications") {
            await loadView("applications");
        }

        if (action === "toggle-application") {
            const application = state.applications.find(
                (item) => item.id === id
            );

            if (application) {
                const novoStatus = !application.ativa;
                const acao = novoStatus ? "reativar" : "suspender";

                const mensagem = novoStatus
                    ? `Reativar a aplicação "${application.nome}"?`
                    : `Suspender a aplicação "${application.nome}"? As chaves de API vinculadas deixarão de funcionar.`;

                const confirmado = await confirmDialog({
                    title: "Alterar situação da aplicação?",
                    description: mensagem,
                    confirmText: "Confirmar",
                    cancelText: "Cancelar",
                    danger: true,
                });

                if (!confirmado) return;

                try {
                    await api(
                        `/aplicacoes/${encodeURIComponent(id)}/status`,
                        {
                            method: "PATCH",
                            body: JSON.stringify({ ativa: novoStatus }),
                        }
                    );

                    showToast(
                        novoStatus
                            ? "Aplicação reativada com sucesso."
                            : "Aplicação suspensa com sucesso."
                    );

                    await loadApplications();

                    if (state.activeView === "collections") {
                        await loadCollections();
                    }

                    if (state.activeView === "keys") {
                        await loadKeys();
                    }
                } catch (error) {
                    if (handleAuthError(error)) return;
                    if (handleDatabaseError(error)) return;

                    showError(
                        $("#applications-error"),
                        error.message || `Não foi possível ${acao} a aplicação.`
                    );
                }
            }
        }

        if (action === "edit-model") {
            openModelForm(state.models.find((item) => item.id === id));
        }

        if (action === "delete-application") {
            const application = state.applications.find((item) => item.id === id);

            if (application) {
                const confirmado = await confirmDialog({
                    title: "Excluir aplicação?",
                    description: `Excluir "${application.nome}" e todos os recursos vinculados? Esta ação não pode ser desfeita.`,
                    confirmText: "Excluir",
                    cancelText: "Cancelar",
                    danger: true,
                });
                if (!confirmado) return;
                try {
                    await api(`/aplicacoes/${encodeURIComponent(id)}`, {
                        method: "DELETE",
                    });

                    showToast("Aplicação e recursos vinculados excluídos.");
                    await loadApplications();
                } catch (error) {
                    if (handleAuthError(error)) return;
                    if (handleDatabaseError(error)) return;

                    showError($("#applications-error"), error.message);
                }
            }
        }

        if (action === "new-collection") {
            const carregou = await loadCollections();

            if (!carregou) return;

            openCollectionForm();
        }

        if (action === "refresh-collections") {
            await loadCollections();
        }

        if (action === "refresh-infrastructure") {
            await loadInfrastructure();
            return;
        }

        if (action === "edit-collection") {
            const collection = state.collections.find(
                (item) => item.id === id
            );

            if (collection) {
                openCollectionForm(collection);
            }
        }

        if (action === "delete-collection") {
            const collection = state.collections.find((item) => item.id === id);
            if (collection) {
                const confirmado = await confirmDialog({
                    title: "Excluir coleção?",
                    description:
                        `Excluir a coleção "${collection.nome}" da aplicação "${collection.aplicacao_nome}"? ` +
                        `${formatNumber(collection.quantidade_embeddings)} embedding(s) vinculados também serão removidos. Esta ação não pode ser desfeita.`,
                    confirmText: "Excluir coleção",
                    cancelText: "Cancelar",
                    danger: true,
                });

                if (!confirmado) return;

                try {
                    await api(`/admin/colecoes/${encodeURIComponent(id)}`, {
                        method: "DELETE",
                    });

                    showToast("Coleção e embeddings vinculados removidos.");
                    await loadCollections();
                } catch (error) {
                    if (handleAuthError(error)) return;
                    if (handleDatabaseError(error)) return;
                    
                    showError($("#collections-error"), error.message);
                }
            }
        }

        if (action === "revoke-key") {
            const key = state.keys.find((item) => item.id === id);

            if (key) {
                const confirmado = await confirmDialog({
                    title: "Revogar chave de API?",
                    description: "A chave será revogada imediatamente e não poderá mais ser utilizada. Esta ação não pode ser desfeita.",
                    confirmText: "Revogar chave",
                    cancelText: "Cancelar",
                    danger: true,
                });
                
                if (!confirmado) return;

                try {
                    await api(
                        `/aplicacoes/chaves/${encodeURIComponent(id)}/revogar`,
                        { method: "PATCH" }
                    );

                    showToast("Chave revogada.");
                    await loadKeys();
                } catch (error) {
                    if (handleAuthError(error)) return;
                    if (handleDatabaseError(error)) return;

                    showError($("#keys-error"), error.message);
                }
            }
        }

        if (action === "toggle-model") {
            const model = state.models.find((item) => item.id === id);

            if (model) {
                try {
                    await api(`/modelos/${encodeURIComponent(id)}`, {
                        method: "PATCH",
                        body: JSON.stringify({ ativo: !model.ativo }),
                    });

                    showToast(model.ativo ? "Modelo desativado." : "Modelo ativado.");
                    await loadModels();
                } catch (error) {
                    if (handleAuthError(error)) return;
                    if (handleDatabaseError(error)) return;

                    showError($("#models-error"), error.message);
                }
            }
        }

        if (action === "copy-secret") {
            const secret = $("#created-secret")?.textContent?.trim();

            if (secret) {
                const sucesso = await copiarTexto(secret);

                if (sucesso) {
                    showToast("Chave copiada.");
                } else {
                    showToast(
                        "Não foi possível copiar automaticamente; selecione e copie a chave."
                    );
                }
            }
        }
    }

    return {
        onAction,
    };
}
