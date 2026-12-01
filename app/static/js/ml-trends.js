(() => {
  const metric = document.getElementById('ml-trend-metric');
  const horizon = document.getElementById('ml-trend-horizon');
  const chart = document.getElementById('ml-trend-chart');
  const status = document.getElementById('ml-trend-status');
  const note = document.getElementById('ml-trend-note');
  const lastHighlight = document.getElementById('ml-trend-last');
  const nextHighlight = document.getElementById('ml-trend-next');
  const changeHighlight = document.getElementById('ml-trend-change');
  if (!metric || !horizon || !chart || !status || !note) return;

  let active = false;
  let controller;

  const monthLabel = (value) => {
    const [year, month] = value.split('-').map(Number);
    return new Intl.DateTimeFormat('es-CO', { month: 'short', year: '2-digit' })
      .format(new Date(year, month - 1, 1));
  };

  const draw = (data) => {
    const history = data.historial || [];
    const forecast = data.proyeccion || [];
    const lastHistory = history[history.length - 1];
    if (lastHighlight) lastHighlight.textContent = lastHistory ? `${lastHistory.valor} · ${monthLabel(lastHistory.periodo)}` : '—';
    if (nextHighlight) nextHighlight.textContent = forecast.length ? `${forecast[0].valor} · ${monthLabel(forecast[0].periodo)}` : 'Sin proyección';
    if (changeHighlight) {
      if (lastHistory && forecast.length) {
        const change = forecast[0].valor - lastHistory.valor;
        const percentage = lastHistory.valor ? (change / lastHistory.valor) * 100 : null;
        changeHighlight.textContent = `${change > 0 ? '+' : ''}${change}${percentage === null ? '' : ` (${percentage > 0 ? '+' : ''}${percentage.toFixed(1)}%)`}`;
      } else changeHighlight.textContent = 'Sin proyección';
    }
    if (!history.length) {
      chart.innerHTML = '<p>No hay meses observados disponibles para esta métrica.</p>';
      return;
    }
    const series = [...history, ...forecast];
    const width = 900;
    const height = 340;
    const pad = { left: 54, right: 24, top: 24, bottom: 54 };
    const plotWidth = width - pad.left - pad.right;
    const plotHeight = height - pad.top - pad.bottom;
    const maxValue = Math.max(
      ...history.map((item) => item.valor),
      ...forecast.map((item) => item.limite_superior),
      1,
    );
    const stepX = series.length > 1 ? plotWidth / (series.length - 1) : 0;
    const xAt = (index) => pad.left + index * stepX;
    const yAt = (value) => pad.top + plotHeight - (value / maxValue) * plotHeight;
    const histPoints = history.map((item, index) => ({
      x: xAt(index), y: yAt(item.valor), item,
    }));
    const forecastPoints = [
      ...(forecast.length ? [histPoints[histPoints.length - 1]] : []),
      ...forecast.map((item, index) => ({
        x: xAt(history.length + index), y: yAt(item.valor), item,
      })),
    ];
    const upper = forecast.map((item, index) =>
      `${xAt(history.length + index)},${yAt(item.limite_superior)}`);
    const lower = forecast.map((item, index) =>
      `${xAt(history.length + index)},${yAt(item.limite_inferior)}`).reverse();
    const band = forecast.length
      ? `M${upper.join(' L')} L${lower.join(' L')} Z`
      : '';
    const histPath = histPoints
      .map((point, index) => `${index ? 'L' : 'M'}${point.x},${point.y}`)
      .join(' ');
    const projectionPath = forecastPoints
      .map((point, index) => `${index ? 'L' : 'M'}${point.x},${point.y}`)
      .join(' ');
    const separatorX = forecast.length ? xAt(history.length - 1) + stepX / 2 : null;
    const ticks = [0, 0.5, 1].map((ratio) => {
      const y = pad.top + plotHeight * (1 - ratio);
      const value = Math.round(maxValue * ratio);
      return `<line x1="${pad.left}" y1="${y}" x2="${width - pad.right}" y2="${y}" class="grid"/>
        <text x="${pad.left - 10}" y="${y + 4}" text-anchor="end" class="axis-label">${value}</text>`;
    }).join('');
    const labelInterval = Math.max(1, Math.ceil(series.length / 9));
    const labels = series.map((item, index) => {
      const isLast = index === series.length - 1;
      if (index % labelInterval !== 0 && !isLast) return '';
      return `<text x="${xAt(index)}" y="${height - 20}" text-anchor="middle" class="axis-label">${monthLabel(item.periodo)}</text>`;
    }).join('');
    const observedPoints = histPoints.map((point) =>
      `<circle cx="${point.x}" cy="${point.y}" r="3.5" class="observed-point" data-tip="${point.item.periodo}: ${point.item.valor} observado"/>`
    ).join('');
    const projectedPoints = forecast.map((item, index) => {
      const x = xAt(history.length + index);
      return `<circle cx="${x}" cy="${yAt(item.valor)}" r="4" class="projected-point" data-tip="${item.periodo}: ${item.valor} proyectado (${item.limite_inferior}–${item.limite_superior})"/>`;
    }).join('');

    chart.innerHTML = `<svg class="ml-trend-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${data.etiqueta}: historial observado y proyección mensual">
      ${ticks}
      ${forecast.length ? `<line x1="${separatorX}" y1="${pad.top}" x2="${separatorX}" y2="${pad.top + plotHeight}" class="forecast-separator"/>` : ''}
      ${band ? `<path d="${band}" class="forecast-band"/>` : ''}
      <path d="${histPath}" class="history-line"/>
      <path d="${projectionPath}" class="projection-line"/>
      ${observedPoints}${projectedPoints}${labels}
      <text x="${Math.max(pad.left, (separatorX ?? width - pad.right) - 8)}" y="${pad.top - 8}" text-anchor="end" class="section-label">OBSERVADO</text>
      ${forecast.length ? `<text x="${Math.min(width - pad.right, separatorX + 8)}" y="${pad.top - 8}" class="section-label">PROYECCIÓN</text>` : ''}
    </svg>`;
  };

  const load = async () => {
    if (!active) return;
    controller?.abort();
    controller = new AbortController();
    status.textContent = 'Calculando la proyección…';
    try {
      const params = new URLSearchParams({ metrica: metric.value, horizonte_meses: horizon.value });
      const response = await fetch(`/ml/tendencias/membresias?${params}`, {
        signal: controller.signal,
      });
      if (!response.ok) throw new Error('No fue posible consultar la serie mensual.');
      const data = await response.json();
      draw(data);
      status.textContent = `${data.periodos_observados} meses observados · horizonte de ${data.horizonte_meses} meses`;
      note.textContent = data.suficientes_datos
        ? data.nota
        : `${data.nota} Se muestra el histórico disponible; la línea de proyección aparecerá cuando existan al menos seis meses consecutivos.`;
    } catch (error) {
      if (error.name !== 'AbortError') {
        status.textContent = error.message || 'No fue posible cargar la proyección.';
        chart.innerHTML = '';
        if (lastHighlight) lastHighlight.textContent = '—';
        if (nextHighlight) nextHighlight.textContent = '—';
        if (changeHighlight) changeHighlight.textContent = '—';
      }
    }
  };

  window.addEventListener('ml:activate', () => {
    active = true;
    load();
  });
  metric.addEventListener('change', load);
  horizon.addEventListener('change', load);
})();
