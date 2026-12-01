"""Proyecciones exploratorias de tendencias mensuales para analistas."""

from math import ceil, sqrt
from typing import Any

import pandas as pd

METRICAS_TENDENCIA: dict[str, str] = {
    "altas_nuevas": "Altas nuevas",
    "renovaciones_efectivas": "Renovaciones",
}

COLUMNAS_METRICA: dict[str, str] = {
    "altas_nuevas": "altas_nuevas_mes",
    "renovaciones_efectivas": "renovaciones_efectivas_mes",
}


def _siguiente_mes(periodo: pd.Period) -> pd.Period:
    """Devuelve el periodo mensual inmediatamente posterior."""
    return periodo + 1


def proyectar_tendencia_mensual(
    serie: pd.DataFrame,
    *,
    metrica: str = "altas_nuevas",
    horizonte_meses: int = 3,
    minimo_periodos: int = 6,
) -> dict[str, Any]:
    """Construye una proyección lineal exploratoria sobre conteos mensuales.

    Args:
        serie: Hechos Gold con periodo_mes_iso y métricas de membresía.
        metrica: Métrica mensual autorizada para proyectar.
        horizonte_meses: Cantidad de meses futuros entre 1 y 12.
        minimo_periodos: Mínimo de observaciones mensuales necesarias.

    Returns:
        Serie histórica, proyección e intervalo exploratorio por periodo.

    Raises:
        ValueError: Si la métrica o el horizonte no están permitidos.
    """
    if metrica not in METRICAS_TENDENCIA:
        raise ValueError("La métrica solicitada no está disponible.")
    if not 1 <= horizonte_meses <= 12:
        raise ValueError("El horizonte debe estar entre 1 y 12 meses.")

    columna_metrica = COLUMNAS_METRICA[metrica]
    if serie.empty or not {"periodo_mes_iso", columna_metrica}.issubset(
        serie.columns
    ):
        return _respuesta_vacia(metrica, horizonte_meses, minimo_periodos)

    datos = (
        serie[["periodo_mes_iso", columna_metrica]]
        .rename(columns={columna_metrica: metrica})
        .copy()
    )
    datos["periodo"] = pd.to_datetime(
        datos["periodo_mes_iso"].astype(str) + "-01", errors="coerce"
    ).dt.to_period("M")
    datos["valor"] = pd.to_numeric(datos[metrica], errors="coerce")
    datos = datos.dropna(subset=["periodo", "valor"])
    if datos.empty:
        return _respuesta_vacia(metrica, horizonte_meses, minimo_periodos)

    mensual = (
        datos.groupby("periodo", as_index=True)["valor"]
        .sum()
        .sort_index()
        .asfreq("M", fill_value=0)
    )
    mes_actual = (
        pd.Timestamp.now(tz="America/Bogota")
        .tz_localize(None)
        .to_period("M")
    )
    ultimo_mes_cerrado = mes_actual - 1
    mensual = mensual.loc[mensual.index <= ultimo_mes_cerrado]
    if mensual.empty:
        return _respuesta_vacia(metrica, horizonte_meses, minimo_periodos)
    mensual = mensual.tail(24)
    historial = [
        {"periodo": str(periodo), "valor": int(round(valor))}
        for periodo, valor in mensual.items()
    ]
    if len(mensual) < minimo_periodos:
        return {
            "metrica": metrica,
            "etiqueta": METRICAS_TENDENCIA[metrica],
            "metodo": "tendencia_lineal_exploratoria",
            "horizonte_meses": horizonte_meses,
            "suficientes_datos": False,
            "periodos_observados": len(mensual),
            "minimo_periodos": minimo_periodos,
            "historial": historial,
            "proyeccion": [],
            "nota": (
                "Se requieren al menos seis meses consecutivos para mostrar "
                "una proyección exploratoria."
            ),
        }

    valores = mensual.astype(float).tolist()
    n = len(valores)
    x_media = (n - 1) / 2
    y_media = sum(valores) / n
    denominador = sum((x - x_media) ** 2 for x in range(n))
    pendiente = (
        sum((x - x_media) * (y - y_media) for x, y in enumerate(valores))
        / denominador
        if denominador
        else 0.0
    )
    intercepto = y_media - pendiente * x_media
    residuales = [
        valor - (intercepto + pendiente * x)
        for x, valor in enumerate(valores)
    ]
    error = sqrt(sum(residuo**2 for residuo in residuales) / max(n - 2, 1))

    futuro: list[dict[str, Any]] = []
    ultimo_periodo = mensual.index[-1]
    for paso in range(1, horizonte_meses + 1):
        periodo = _siguiente_mes(ultimo_periodo + paso - 1)
        posicion = n - 1 + paso
        prediccion = max(0, intercepto + pendiente * posicion)
        factor_prediccion = sqrt(
            1 + 1 / n + (posicion - x_media) ** 2 / denominador
        )
        margen = 1.96 * error * factor_prediccion
        futuro.append(
            {
                "periodo": str(periodo),
                "valor": int(round(prediccion)),
                "limite_inferior": max(0, int(ceil(prediccion - margen))),
                "limite_superior": max(0, int(ceil(prediccion + margen))),
            }
        )

    return {
        "metrica": metrica,
        "etiqueta": METRICAS_TENDENCIA[metrica],
        "metodo": "tendencia_lineal_exploratoria",
        "horizonte_meses": horizonte_meses,
        "suficientes_datos": True,
        "periodos_observados": n,
        "minimo_periodos": minimo_periodos,
        "historial": historial,
        "proyeccion": futuro,
        "nota": (
            "Estimación exploratoria basada en tendencia lineal histórica; "
            "la banda muestra incertidumbre estadística y no es una garantía."
        ),
    }


def _respuesta_vacia(
    metrica: str, horizonte_meses: int, minimo_periodos: int
) -> dict[str, Any]:
    """Crea una respuesta consistente cuando no hay periodos utilizables."""
    return {
        "metrica": metrica,
        "etiqueta": METRICAS_TENDENCIA[metrica],
        "metodo": "tendencia_lineal_exploratoria",
        "horizonte_meses": horizonte_meses,
        "suficientes_datos": False,
        "periodos_observados": 0,
        "minimo_periodos": minimo_periodos,
        "historial": [],
        "proyeccion": [],
        "nota": "No hay datos mensuales disponibles para esta métrica.",
    }
