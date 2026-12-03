
const INTERVALO_VERIFICACAO = 5000;
const TIMEOUT_VERIFICACAO = 3000;

export function criarMonitorSaude() {
    const indicador = document.getElementById("api-connection-status");

    let timer = null;
    let verificacaoEmAndamento = false;

    function atualizarIndicador(status, mensagem) {
        if (!indicador) return;

        indicador.dataset.status = status;
        indicador.textContent = mensagem;
    }

    async function verificarAPI() {
        if (verificacaoEmAndamento) return;

        verificacaoEmAndamento = true;

        atualizarIndicador("checking", "Verificando conexão...");

        const controller = new AbortController();

        const timeout = setTimeout(
            () => controller.abort(),
            TIMEOUT_VERIFICACAO
        );

        try {
            const response = await fetch("/status", {
                method: "GET",
                cache: "no-store",
                signal: controller.signal,
            });

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }

            const resultado = await response.json();

            if (resultado.status !== "operacional") {
                throw new Error("API não operacional.");
            }

            atualizarIndicador("online", "API conectada");

        } catch (error) {
            console.warn("Falha na verificação da API:", error);

            atualizarIndicador("offline", "API desconectada");

        } finally {
            clearTimeout(timeout);
            verificacaoEmAndamento = false;
        }
    }

    function agendarVerificacao() {
        clearTimeout(timer);

        if (document.hidden) return;

        timer = setTimeout(async () => {
            await verificarAPI();
            agendarVerificacao();
        }, INTERVALO_VERIFICACAO);
    }

    function iniciar() {
        verificarAPI().finally(agendarVerificacao);

        document.addEventListener(
            "visibilitychange",
            aoAlterarVisibilidade
        );
    }

    function aoAlterarVisibilidade() {
        clearTimeout(timer);

        if (!document.hidden) {
            verificarAPI().finally(agendarVerificacao);
        }
    }

    function parar() {
        clearTimeout(timer);

        document.removeEventListener(
            "visibilitychange",
            aoAlterarVisibilidade
        );
    }

    return {
        iniciar,
        parar,
        verificarAPI,
    };
}
