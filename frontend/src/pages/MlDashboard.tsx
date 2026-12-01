import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { mlApi } from '../api/ml';
import type { MlCase, MlOverview, MlResult, MlResultPage } from '../types';

const PAGE_SIZE = 200;
const CASES: Array<{ id: MlCase; title: string; kind: string; description: string }> = [
  { id: 'fidelidad_rfm_s', title: 'Fidelización', kind: 'No supervisado · RFM-S', description: 'Segmentos descriptivos de empresas con satisfacción observada.' },
  { id: 'recomendacion_linea', title: 'Recomendaciones', kind: 'Afinidad histórica', description: 'Línea con mayor afinidad en el historial de eventos de cada empresa.' },
  { id: 'churn_heuristico', title: 'Riesgo de churn', kind: 'Score heurístico', description: 'Puntos y semáforo calculados por reglas de negocio en Gold.' },
  { id: 'lead_prioridad', title: 'Lead scoring', kind: 'Prioridad descriptiva', description: 'Orden de seguimiento basado en interacciones positivas observadas.' },
];

export function MlDashboard() {
  const [activeCase, setActiveCase] = useState<MlCase>('fidelidad_rfm_s');
  const [overview, setOverview] = useState<MlOverview | null>(null);
  const [page, setPage] = useState<MlResultPage | null>(null);
  const [companyDraft, setCompanyDraft] = useState('');
  const [company, setCompany] = useState('');
  const [segmentDraft, setSegmentDraft] = useState('');
  const [segment, setSegment] = useState('');
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [loadingPage, setLoadingPage] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const refreshSummary = useCallback(async () => {
    setLoadingSummary(true);
    try {
      const result = await mlApi.overview();
      setOverview(result);
      setError(null);
      setLastUpdated(new Date());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo consultar Machine Learning.');
    } finally {
      setLoadingSummary(false);
    }
  }, []);

  const refreshPage = useCallback(async () => {
    setLoadingPage(true);
    try {
      const firstPage = await mlApi.results(activeCase, {
        limit: PAGE_SIZE,
        company,
        segment,
      });
      const remainingOffsets = [];
      for (let pageOffset = PAGE_SIZE; pageOffset < firstPage.total; pageOffset += PAGE_SIZE) {
        remainingOffsets.push(pageOffset);
      }
      const remainingPages = await Promise.all(remainingOffsets.map((pageOffset) =>
        mlApi.results(activeCase, {
          limit: PAGE_SIZE,
          offset: pageOffset,
          company,
          segment,
        })
      ));
      setPage({
        ...firstPage,
        items: [firstPage, ...remainingPages].flatMap((result) => result.items),
      });
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo consultar el caso de uso.');
    } finally {
      setLoadingPage(false);
    }
  }, [activeCase, company, segment]);

  useEffect(() => {
    void refreshSummary();
  }, [refreshSummary]);

  useEffect(() => {
    const activate = () => {
      void refreshSummary();
      void refreshPage();
    };
    window.addEventListener('ml:activate', activate);
    return () => window.removeEventListener('ml:activate', activate);
  }, [refreshPage, refreshSummary]);

  useEffect(() => {
    void refreshPage();
  }, [refreshPage]);

  const current = CASES.find(({ id }) => id === activeCase)!;
  const caseStatus = (id: MlCase) => overview?.casos_uso.find((item) => item.caso_uso === id);
  const availableTotal = overview?.resultados_totales ?? 0;
  const lastCutoff = overview?.fecha_corte ?? null;

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCompany(companyDraft.trim());
    setSegment(segmentDraft.trim());
  }

  function selectCase(id: MlCase) {
    setActiveCase(id);
    setSegmentDraft('');
    setSegment('');
  }

  const visiblePage = page?.caso_uso === activeCase ? page : null;

  return (
    <div className="ml-shell">
      <header className="ml-header">
        <div>
          <p className="ml-eyebrow">ACTHO 360 · ANALÍTICA RESPONSABLE</p>
          <h1>Machine Learning</h1>
          <p className="ml-muted">Resultados descriptivos y heurísticos conectados con Gold. Ningún score de afinidad se interpreta como probabilidad.</p>
        </div>
        <button className="ml-button ml-button--primary" onClick={() => { void refreshSummary(); void refreshPage(); }} disabled={loadingSummary || loadingPage}>
          {loadingSummary || loadingPage ? 'Actualizando…' : 'Actualizar datos'}
        </button>
      </header>

      <section className="ml-overview" aria-label="Resumen de Machine Learning">
        <SummaryCard label="Resultados disponibles" value={loadingSummary ? '…' : formatNumber(availableTotal)} detail="En el corte vigente" icon="Σ" />
        <SummaryCard label="Último corte" value={lastCutoff ?? 'Sin datos'} detail={lastUpdated ? `Consultado ${formatDateTime(lastUpdated)}` : 'Fecha registrada por resultado'} icon="◷" />
        <SummaryCard label="Métodos activos" value={String(overview?.casos_uso.filter((item) => item.resultados_disponibles > 0).length ?? 0)} detail="De 4 casos de uso" icon="◈" />
        <SummaryCard label="Modelos aprobados disponibles" value={String(overview?.modelos_aprobados_disponibles ?? 0)} detail="Artefactos con manifiesto aprobado" icon="◎" />
      </section>

      <section className="ml-case-grid" aria-label="Casos de uso">
        {CASES.map((item, index) => (
          <button
            className={`ml-case-card${activeCase === item.id ? ' is-active' : ''}`}
            key={item.id}
            onClick={() => selectCase(item.id)}
            aria-pressed={activeCase === item.id}
          >
            <span className="ml-case-index">0{index + 1}</span>
            <span className="ml-case-title">{item.title}</span>
            <span className="ml-case-kind">{item.kind}</span>
            <strong>{loadingSummary ? '…' : formatNumber(caseStatus(item.id)?.resultados_disponibles ?? 0)}</strong>
            <span className="ml-case-status">{caseStatus(item.id)?.estado ?? 'SIN_RESULTADOS'} · {item.kind}</span>
            <span className="ml-case-caption">{item.description}</span>
          </button>
        ))}
      </section>

      {error && <div className="ml-alert" role="alert">{error}</div>}
      {!error && availableTotal === 0 && !loadingSummary && (
        <div className="ml-alert ml-alert--info" role="status">
          Todavía no hay resultados persistidos. Tras validar la migración, ejecuta el proceso descriptivo para poblar Gold.
        </div>
      )}

      <section className="ml-workspace" aria-labelledby="ml-active-title">
        <div className="ml-workspace-heading">
          <div>
            <p className="ml-eyebrow">{current.kind}</p>
            <h2 id="ml-active-title">{current.title}</h2>
            <p className="ml-muted">{current.description}</p>
          </div>
          {(caseStatus(activeCase)?.version || caseStatus(activeCase)?.fecha_corte) && <span className="ml-version">{caseStatus(activeCase)?.version ?? 'Sin versión'} · corte {formatDate(caseStatus(activeCase)?.fecha_corte ?? null)}</span>}
        </div>

        {activeCase === 'churn_heuristico' && (
          <div className="ml-alert ml-alert--info" role="note">
            Modelo predictivo de Churn no disponible: etiquetas insuficientes para entrenamiento validado. Los datos de esta vista son un score heurístico, no una probabilidad.
          </div>
        )}
        {activeCase === 'lead_prioridad' && (
          <div className="ml-alert ml-alert--info" role="note">
            Esta lista prioriza interacción histórica observada. No estima probabilidad de conversión ni considera la ausencia de cierre como resultado negativo.
          </div>
        )}

        <form className="ml-filters" onSubmit={applyFilters}>
          <label>
            Buscar empresa
            <input value={companyDraft} onChange={(event) => setCompanyDraft(event.target.value)} placeholder="ID de empresa" />
          </label>
          <label>
            {activeCase === 'recomendacion_linea' ? 'Línea recomendada' : activeCase === 'churn_heuristico' || activeCase === 'fidelidad_rfm_s' ? 'Segmento / semáforo' : 'Criterio'}
            <input value={segmentDraft} onChange={(event) => setSegmentDraft(event.target.value)} placeholder="Filtro exacto (opcional)" />
          </label>
          <button className="ml-button ml-button--primary" type="submit">Aplicar filtros</button>
          <button className="ml-button" type="button" onClick={() => { setCompanyDraft(''); setCompany(''); setSegmentDraft(''); setSegment(''); }}>Limpiar</button>
        </form>

        {loadingPage ? (
          <p className="ml-empty" role="status">Cargando resultados…</p>
        ) : visiblePage && visiblePage.items.length > 0 ? (
          <MlAnalysisView caso={activeCase} rows={visiblePage.items} cutoff={visiblePage.fecha_corte} />
        ) : (
          <p className="ml-empty">No hay resultados para este corte y estos filtros.</p>
        )}
      </section>
    </div>
  );
}

function SummaryCard({ label, value, detail, icon }: { label: string; value: string; detail: string; icon: string }) {
  return <article className="ml-summary-card"><span className="ml-summary-icon" aria-hidden="true">{icon}</span><p>{label}</p><strong>{value}</strong><small>{detail}</small></article>;
}

function FidelityProfile({ rows, clusters }: { rows: MlResult[]; clusters: Array<{ name: string; count: number; features: Record<string, number> }> }) {
  if (!rows.length) return null;
  const colors = ['#3d45c9', '#1b9f86', '#d79428', '#8a62c4', '#df6470'];
  const maxCount = Math.max(...clusters.map(({ count }) => count), 1);
  const featureNames: Record<string, string> = {
    recency: 'Recencia', frequency: 'Frecuencia', amplitude: 'Amplitud', tenure: 'Antigüedad', satisfaction: 'Satisfacción',
  };
  return (
    <div className="ml-profile-grid">
      <article className="ml-chart-card">
        <div className="ml-chart-heading"><div><p className="ml-eyebrow">COHORTE CON SATISFACCIÓN</p><h3>Distribución de segmentos</h3></div><span>{formatNumber(rows.length)} empresas</span></div>
        <div className="ml-distribution" role="img" aria-label={`Distribución de empresas en ${clusters.length} segmentos descriptivos`}>
          {clusters.map((cluster, index) => (
            <div className="ml-distribution-row" key={cluster.name}>
              <span>{cluster.name}</span><div className="ml-bar-track"><i style={{ width: `${(cluster.count / maxCount) * 100}%`, background: colors[index % colors.length] }} /></div><strong>{cluster.count}</strong>
            </div>
          ))}
        </div>
      </article>
      <article className="ml-chart-card">
        <div className="ml-chart-heading"><div><p className="ml-eyebrow">PERFIL MEDIO</p><h3>Variables por segmento</h3></div><span>Índice percentil 0–100</span></div>
        <div className="ml-feature-profiles">
          {clusters.slice(0, 4).map((cluster, index) => (
            <div className="ml-feature-cluster" key={cluster.name}>
              <strong style={{ color: colors[index % colors.length] }}>{cluster.name}</strong>
              {Object.entries(featureNames).map(([feature, label]) => {
                const value = cluster.features[feature] ?? 0;
                return <div className="ml-feature-row" key={feature}><span>{label}</span><div className="ml-bar-track"><i style={{ width: `${Math.max(0, Math.min(value, 100))}%`, background: colors[index % colors.length] }} /></div><b>{value.toFixed(0)}</b></div>;
              })}
            </div>
          ))}
        </div>
      </article>
    </div>
  );
}

function MlAnalysisView({ caso, rows, cutoff }: { caso: MlCase; rows: MlResult[]; cutoff: string | null }) {
  const eventBuckets = bucketCounts(
    rows.filter((row) => row.soporte !== null).map((row) => row.soporte ?? 0),
    [1, 2, 4, Number.POSITIVE_INFINITY],
    ['1 evento', '2 eventos', '3–4 eventos', '5+ eventos'],
  );
  const categories = caso === 'lead_prioridad'
    ? eventBuckets
    : countBy(rows, (row) => row.segmento_o_linea ?? 'Sin clasificar');
  const scoreLabel = caso === 'fidelidad_rfm_s'
    ? 'Índice descriptivo RFM-S'
    : caso === 'recomendacion_linea'
      ? 'Afinidad histórica (%)'
      : caso === 'churn_heuristico'
        ? 'Puntos heurísticos'
        : 'Eventos observados por empresa';
  const scored = rows.filter((row) => row.score !== null && Number.isFinite(row.score));
  const meanScore = scored.length
    ? scored.reduce((sum, row) => sum + (row.score ?? 0), 0) / scored.length
    : null;
  const supportRows = rows.filter((row) => row.soporte !== null && Number.isFinite(row.soporte));
  const meanSupport = supportRows.length
    ? supportRows.reduce((sum, row) => sum + (row.soporte ?? 0), 0) / supportRows.length
    : null;
  const scoreBuckets = bucketCounts(
    scored.map((row) => row.score ?? 0),
    [19, 39, 59, 79, 100],
    ['0–19', '20–39', '40–59', '60–79', '80–100'],
  );
  const scoreChartTitle = 'Distribución del indicador';
  const signalRows = caso === 'churn_heuristico' ? countSignals(rows) : [];
  const recommendationSupport = caso === 'recomendacion_linea'
    ? bucketCounts(supportRows.map((row) => row.soporte ?? 0), [1, 2, 4, Number.POSITIVE_INFINITY], ['1 evento', '2 eventos', '3–4 eventos', '5+ eventos'])
    : [];
  const clusters = useMemo(
    () => caso === 'fidelidad_rfm_s' ? buildClusterProfile(rows) : [],
    [caso, rows],
  );
  const metricValue = caso === 'lead_prioridad'
    ? (meanSupport === null ? '—' : meanSupport.toFixed(1))
    : (meanScore === null ? '—' : meanScore.toFixed(1));
  const metricCount = caso === 'lead_prioridad' ? supportRows.length : scored.length;
  const metricDetail = caso === 'lead_prioridad' ? 'eventos observados promedio' : 'promedio del grupo';

  return (
    <div className="ml-analysis">
      <div className="ml-analysis-summary" aria-label="Resumen del análisis">
        <SummaryCard label="Empresas analizadas" value={formatNumber(rows.length)} detail={cutoff ? `Corte ${formatDate(cutoff)}` : 'Sin corte registrado'} icon="▦" />
        <SummaryCard label={scoreLabel} value={metricValue} detail={`${metricDetail} · ${formatNumber(metricCount)} con dato`} icon="∿" />
        <SummaryCard label="Categorías" value={formatNumber(categories.length)} detail="Segmentos o líneas observadas" icon="◈" />
      </div>
      <div className="ml-analysis-grid">
        <BarChart title={caso === 'lead_prioridad' ? 'Intensidad de interacción' : 'Distribución por categoría'} subtitle={caso === 'lead_prioridad' ? 'Empresas agrupadas por eventos observados' : 'Empresas por segmento, línea o semáforo'} items={topCounts(categories)} valueLabel="empresas" />
        {caso !== 'lead_prioridad' && <BarChart title={scoreChartTitle} subtitle={caso === 'churn_heuristico' ? 'Puntos heurísticos, no probabilidad de churn' : scoreLabel} items={scoreBuckets} valueLabel="empresas" />}
        {caso === 'fidelidad_rfm_s' && <FidelityProfile rows={rows} clusters={clusters} />}
        {caso === 'recomendacion_linea' && <BarChart title="Eventos que respaldan la afinidad" subtitle="Eventos distintos por empresa" items={recommendationSupport} valueLabel="empresas" />}
        {caso === 'churn_heuristico' && <BarChart title="Señales de riesgo observadas" subtitle="Empresas con cada alerta activa" items={signalRows} valueLabel="empresas" />}
      </div>
      <p className="ml-analysis-footnote">Gráficos calculados sobre todos los resultados filtrados del corte vigente. Los indicadores son descriptivos; no representan probabilidades.</p>
    </div>
  );
}

function BarChart({ title, subtitle, items, valueLabel }: { title: string; subtitle: string; items: ChartDatum[]; valueLabel: string }) {
  const max = Math.max(...items.map((item) => item.value), 1);
  return (
    <figure className="ml-chart-card ml-breakdown-chart">
      <figcaption className="ml-chart-heading"><div><p className="ml-eyebrow">ANÁLISIS DEL CORTE</p><h3>{title}</h3><p>{subtitle}</p></div><span>{formatNumber(items.reduce((sum, item) => sum + item.value, 0))} {valueLabel}</span></figcaption>
      {items.length ? (
        <ul className="ml-breakdown-list">
          {items.map((item) => (
            <li className="ml-breakdown-row" key={item.label}>
              <span title={item.label}>{item.label}</span>
              <span className="ml-bar-track" aria-hidden="true"><i style={{ inlineSize: `${(item.value / max) * 100}%` }} /></span>
              <strong>{formatNumber(item.value)}</strong>
            </li>
          ))}
        </ul>
      ) : <p className="ml-empty">Sin valores disponibles para este gráfico.</p>}
    </figure>
  );
}

interface ChartDatum { label: string; value: number; }

function countBy(rows: MlResult[], key: (row: MlResult) => string) {
  const counts = new Map<string, number>();
  rows.forEach((row) => {
    const label = key(row);
    counts.set(label, (counts.get(label) ?? 0) + 1);
  });
  return [...counts.entries()].map(([label, value]) => ({ label, value }));
}

function topCounts(items: ChartDatum[], limit = 7): ChartDatum[] {
  const sorted = [...items].sort((left, right) => right.value - left.value);
  const top = sorted.slice(0, limit);
  const rest = sorted.slice(limit).reduce((sum, item) => sum + item.value, 0);
  return rest ? [...top, { label: 'Otras categorías', value: rest }] : top;
}

function bucketCounts(values: number[], upperBounds: number[], labels: string[]): ChartDatum[] {
  const buckets = labels.map((label) => ({ label, value: 0 }));
  values.forEach((value) => {
    const index = upperBounds.findIndex((boundary) => value <= boundary);
    if (index >= 0 && buckets[index]) buckets[index].value += 1;
  });
  return buckets.filter((bucket) => bucket.value > 0);
}

function countSignals(rows: MlResult[]): ChartDatum[] {
  const names: Record<string, string> = {
    alerta_vencimiento_90d: 'Vencimiento en 90 días',
    alerta_sin_participacion_trimestre: 'Sin participación reciente',
    alerta_baja_satisfaccion: 'Satisfacción baja',
    alerta_monocontacto: 'Un solo contacto',
  };
  return Object.entries(names).map(([key, label]) => ({
    label,
    value: rows.filter((row) => row.justificacion[key] === true).length,
  }));
}

function buildClusterProfile(rows: MlResult[]) {
  const groups = new Map<string, MlResult[]>();
  rows.forEach((row) => {
    const name = row.segmento_o_linea ?? 'SIN_SEGMENTO';
    groups.set(name, [...(groups.get(name) ?? []), row]);
  });
  return [...groups.entries()].map(([name, items]) => {
    const features = ['recency', 'frequency', 'amplitude', 'tenure', 'satisfaction'];
    return {
      name,
      count: items.length,
      features: Object.fromEntries(features.map((feature) => {
        const values = items.map((item) => Number(item.justificacion[feature])).filter(Number.isFinite);
        return [feature, values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0];
      })),
    };
  }).sort((left, right) => left.name.localeCompare(right.name));
}

function formatNumber(value: number) {
  return new Intl.NumberFormat('es-CO').format(value);
}

function formatDate(value: string | null) {
  if (!value) return '—';
  const parsed = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(parsed.valueOf()) ? value : new Intl.DateTimeFormat('es-CO').format(parsed);
}

function formatDateTime(value: Date) {
  return new Intl.DateTimeFormat('es-CO', { hour: '2-digit', minute: '2-digit' }).format(value);
}
