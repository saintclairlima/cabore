from typing import List, Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update

from app.models.modelos import ModeloEmbedding
from app.schemas.schemas import AtualizarModeloEmbeddingSchema, CriarModeloEmbeddingSchema


async def criar_modelo_embedding(
    sessao: AsyncSession, dados: CriarModeloEmbeddingSchema
) -> ModeloEmbedding:
    """Cadastra um novo modelo de embedding no sistema."""

    modelo_id = dados.id.strip()
    existente = await sessao.scalar(
        select(ModeloEmbedding).where(ModeloEmbedding.id == modelo_id)
    )
    if existente:
        raise ValueError(f"Já existe um modelo de embedding cadastrado com o ID '{modelo_id}'.")

    novo_modelo = ModeloEmbedding(
        id=modelo_id,
        nome=dados.nome.strip(),
        provedor=dados.provedor.strip(),
        dimensoes=dados.dimensoes,
        identificador_repositorio=dados.identificador_repositorio.strip() if dados.identificador_repositorio else None,
        metrica_distancia=dados.metrica_distancia,
    )

    sessao.add(novo_modelo)
    await sessao.commit()
    await sessao.refresh(novo_modelo)
    return novo_modelo


async def obter_modelo_por_id(sessao: AsyncSession, modelo_id: str) -> ModeloEmbedding:
    """Busca um modelo de embedding pelo seu ID."""
    resultado = await sessao.execute(
        select(ModeloEmbedding).where(ModeloEmbedding.id == modelo_id)
    )
    modelo = resultado.scalar_one_or_none()
    if not modelo:
        raise ValueError(f"Modelo de embedding com ID '{modelo_id}' não encontrado.")
    return modelo


async def listar_modelos_embedding(
    sessao: AsyncSession, limite: int = 50, deslocamento: int = 0
) -> List[ModeloEmbedding]:
    """Lista todos os modelos de embedding suportados pelo sistema."""
    resultado = await sessao.execute(
        select(ModeloEmbedding).offset(deslocamento).limit(limite)
    )
    return list(resultado.scalars().all())


async def alterar_status_modelo(
    sessao: AsyncSession, modelo_id: str, ativo: bool
) -> Optional[ModeloEmbedding]:
    """Ativa ou desativa um modelo de embedding."""
    stmt = (
        update(ModeloEmbedding)
        .where(ModeloEmbedding.id == modelo_id)
        .values(ativo=ativo)
        .returning(ModeloEmbedding)
    )
    resultado = await sessao.execute(stmt)
    await sessao.commit()
    return resultado.scalar_one_or_none()


async def atualizar_modelo_embedding(
    sessao: AsyncSession, modelo_id: str, dados: AtualizarModeloEmbeddingSchema
) -> Optional[ModeloEmbedding]:
    """Atualiza os dados cadastrais permitidos de um modelo de embedding."""
    modelo = await obter_modelo_por_id(sessao, modelo_id)
    if not modelo:
        return None

    # Pega apenas os campos que foram enviados na requisição
    dados_atualizacao = dados.model_dump(exclude_unset=True)

    for campo, valor in dados_atualizacao.items():
        setattr(modelo, campo, valor)

    await sessao.commit()
    await sessao.refresh(modelo)
    return modelo


async def obter_status_modelos(
    sessao: AsyncSession,
) -> dict:
    """Retorna os modelos cadastrados e seus estados no motor de inferência."""

    from app.services.inferencia_service import motor_inferencia

    modelos = await listar_modelos_embedding(
        sessao=sessao,
        limite=1000,
        deslocamento=0,
    )

    status_motor = motor_inferencia.obter_status()
    modelos_carregados = set(status_motor["modelos_carregados"])
    modelos_testados = set(status_motor["modelos_com_inferencia_sucesso"])

    lista_modelos = [
        {
            "id": modelo.id,
            "nome": modelo.nome,
            "provedor": modelo.provedor,
            "dimensoes": modelo.dimensoes,
            "identificador_repositorio": modelo.identificador_repositorio,
            "ativo": modelo.ativo,
            "carregado": modelo.id in modelos_carregados,
            "inferencia_testada_com_sucesso": modelo.id in modelos_testados,
        }
        for modelo in modelos
    ]

    modelos_ativos = [
        modelo for modelo in lista_modelos
        if modelo["ativo"]
    ]

    modelos_inativos = [
        modelo for modelo in lista_modelos
        if not modelo["ativo"]
    ]

    modelos_ativos_carregados = sum(
        modelo["carregado"] for modelo in modelos_ativos
    )

    modelos_ativos_nao_carregados = (
        len(modelos_ativos) - modelos_ativos_carregados
    )

    return {
        "motor": status_motor,
        "total_modelos": len(lista_modelos),
        "modelos_carregados": modelos_ativos_carregados,
        "modelos_nao_carregados": modelos_ativos_nao_carregados,
        "modelos_inativos": len(modelos_inativos),
        "modelos": lista_modelos,
    }

