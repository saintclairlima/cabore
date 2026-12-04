
const INTERVALO_VERIFICACAO = 5000;
const TIMEOUT_VERIFICACAO = 3000;
const INTERVALO_VERIFICACAO_BANCO = 15000;
const INTERVALO_VERIFICACAO_INFRA = 5000;

export function criarMonitorSaude({
    onStatusChange,
    onDatabaseStatusChange,
    onInfrastructureRefresh,
} = {}) {
    const indicador = document.getElementById("api-connection-status");

    let timer = null;
    let timerBanco = null;
    let verificacaoEmAndamento = false;
    let ultimoStatus = "checking";
    let ultimoStatusBanco = "unknown";
    let verificacaoBancoEmAndamento = false;
    let timerInfraestrutura = null;
    let monitorandoInfraestrutura = false;
    let verificacaoInfraestruturaEmAndamento = false;
    let controllerAPI = null;
    let controllerBanco = null;
    let encerrado = false;

    
    function atualizarIndicador(status, mensagem) {
        if (indicador) {
            indicador.dataset.status = status;
            indicador.textContent = mensagem;
        }

        if (status === ultimoStatus) return;

        const statusAnterior = ultimoStatus;
        ultimoStatus = status;

        if (typeof onStatusChange === "function") {
            try {
                onStatusChange({
                    status,
                    statusAnterior,
                });
            } catch (error) {
                console.error(
                    "Erro ao notificar mudança de saúde:",
                    error
                );
            }
        }

        if (status === "offline") {
            clearTimeout(timerBanco);
            atualizarStatusBanco("unknown");
        }

        if (status === "online" && statusAnterior !== "online") {
            clearTimeout(timerBanco);

            verificarBanco().finally(agendarVerificacaoBanco);
        }
    }



    function atualizarStatusBanco(status) {
        if (status === ultimoStatusBanco) return;

        const statusAnterior = ultimoStatusBanco;
        ultimoStatusBanco = status;

        if (typeof onDatabaseStatusChange === "function") {
            try {
                onDatabaseStatusChange({
                    status,
                    statusAnterior,
                });
            } catch (error) {
                console.error(
                    "Erro ao notificar mudança no banco:",
                    error
                );
            }
        }
    }


    async function verificarBanco() {
        if (encerrado) return;

        // Não consulta o banco se a API estiver offline.
        if (ultimoStatus !== "online") {
            atualizarStatusBanco("unknown");
            return;
        }

        if (verificacaoBancoEmAndamento) return;

        verificacaoBancoEmAndamento = true;

        const controller = new AbortController();
        controllerBanco = controller;

        const timeout = setTimeout(
            () => controller.abort(),
            TIMEOUT_VERIFICACAO
        );

        try {
            const response = await fetch("/ready", {
                method: "GET",
                cache: "no-store",
                signal: controller.signal,
            });

            const resultado = await response.json();

            if (encerrado || controllerBanco !== controller) return;

            const statusBanco = resultado?.dependencias?.banco;

            if (statusBanco === "operacional") {
                atualizarStatusBanco("operational");
            } else if (statusBanco === "indisponivel") {
                atualizarStatusBanco("offline");
            } else {
                atualizarStatusBanco("unknown");
            }

        } catch (error) {
            if (encerrado || controllerBanco !== controller) return;

            console.warn(
                "Não foi possível verificar o banco:",
                error
            );

            atualizarStatusBanco("unknown");

        } finally {
            clearTimeout(timeout);

            if (controllerBanco === controller) {
                controllerBanco = null;
            }

            verificacaoBancoEmAndamento = false;
        }
    }


    function agendarVerificacaoBanco() {
        clearTimeout(timerBanco);

        if (encerrado || document.hidden || ultimoStatus !== "online") {
            return;
        }

        timerBanco = setTimeout(async () => {
            await verificarBanco();
            agendarVerificacaoBanco();
        }, INTERVALO_VERIFICACAO_BANCO);
    }


    async function verificarAPI() {
        if (encerrado || verificacaoEmAndamento) return;

        verificacaoEmAndamento = true;

        const controller = new AbortController();
        controllerAPI = controller;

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

            if (encerrado || controllerAPI !== controller) return;

            atualizarIndicador("online", "API conectada");

        } catch (error) {
            // Cancelamento provocado pelo encerramento do monitor.
            if (encerrado || controllerAPI !== controller) return;

            console.warn("Falha na verificação da API:", error);

            atualizarIndicador("offline", "API desconectada");

        } finally {
            clearTimeout(timeout);

            if (controllerAPI === controller) {
                controllerAPI = null;
            }

            verificacaoEmAndamento = false;
        }
    }
    

    async function atualizarInfraestrutura() {
        if (
            !monitorandoInfraestrutura ||
            document.hidden ||
            ultimoStatus !== "online" ||
            verificacaoInfraestruturaEmAndamento
        ) {
            return;
        }

        verificacaoInfraestruturaEmAndamento = true;

        try {
            if (typeof onInfrastructureRefresh === "function") {
                await onInfrastructureRefresh();
            }
        } catch (error) {
            console.warn(
                "Erro ao atualizar o monitoramento da infraestrutura:",
                error
            );
        } finally {
            verificacaoInfraestruturaEmAndamento = false;
        }
    }

    function agendarVerificacaoInfraestrutura() {
        clearTimeout(timerInfraestrutura);

        if (
            !monitorandoInfraestrutura ||
            document.hidden ||
            ultimoStatus !== "online"
        ) {
            return;
        }

        timerInfraestrutura = setTimeout(async () => {
            await atualizarInfraestrutura();
            agendarVerificacaoInfraestrutura();
        }, INTERVALO_VERIFICACAO_INFRA);
    }

    function iniciarMonitoramentoInfraestrutura() {
        monitorandoInfraestrutura = true;

        clearTimeout(timerInfraestrutura);

        if (document.hidden || ultimoStatus !== "online") {
            return;
        }

        atualizarInfraestrutura().finally(
            agendarVerificacaoInfraestrutura
        );
    }

    function pararMonitoramentoInfraestrutura() {
        monitorandoInfraestrutura = false;
        clearTimeout(timerInfraestrutura);
    }
    

    function agendarVerificacao() {
        clearTimeout(timer);

        if (encerrado || document.hidden) return;

        timer = setTimeout(async () => {
            await verificarAPI();
            agendarVerificacao();
        }, INTERVALO_VERIFICACAO);
    }

    function aoAlterarVisibilidade() {
        clearTimeout(timer);
        clearTimeout(timerBanco);
        clearTimeout(timerInfraestrutura);

        if (!document.hidden) {
            verificarAPI().finally(() => {
                agendarVerificacao();

                if (ultimoStatus === "online") {
                    verificarBanco().finally(agendarVerificacaoBanco);

                    if (monitorandoInfraestrutura) {
                        iniciarMonitoramentoInfraestrutura();
                    }
                }
            });
        }
    }

    function iniciar() {
        encerrado = false;

        verificarAPI().finally(agendarVerificacao);

        document.addEventListener(
            "visibilitychange",
            aoAlterarVisibilidade
        );
    }

    function parar() {
        encerrado = true;

        // Cancela os temporizadores.
        clearTimeout(timer);
        clearTimeout(timerBanco);
        clearTimeout(timerInfraestrutura);

        // Cancela as requisições em andamento.
        controllerAPI?.abort();
        controllerBanco?.abort();

        controllerAPI = null;
        controllerBanco = null;

        // Desativa o monitoramento da infraestrutura.
        monitorandoInfraestrutura = false;

        document.removeEventListener(
            "visibilitychange",
            aoAlterarVisibilidade
        );
    }

    return {
        iniciar,
        parar,
        verificarAPI,
        iniciarMonitoramentoInfraestrutura,
        pararMonitoramentoInfraestrutura,
    };
}
