# Tendencias mensuales exploratorias

El endpoint `GET /ml/tendencias/membresias` presenta el historial Gold de altas nuevas o
renovaciones efectivas y una proyección de hasta doce meses. El gráfico del panel ML
separa los periodos observados de los proyectados y dibuja una banda de incertidumbre.

La versión inicial ajusta una tendencia lineal a los últimos 24 meses disponibles. Solo
calcula proyección si encuentra por lo menos seis meses consecutivos; los huecos dentro
de la serie se representan como cero. La banda se deriva del error residual del ajuste.
Es un baseline exploratorio, no un modelo aprobado ni una probabilidad calibrada. No
incorpora estacionalidad ni eventos futuros conocidos, y con el histórico corto actual
debe usarse como escenario orientativo.

Parámetros:

- `metrica`: `altas_nuevas` o `renovaciones_efectivas`.
- `horizonte_meses`: entero entre 1 y 12, predeterminado 3.

La respuesta incluye la serie observada, la proyección por mes, límites inferior y
superior, cantidad de periodos utilizados y una nota del método. No persiste resultados
en Gold ni modifica los modelos supervisados existentes.
