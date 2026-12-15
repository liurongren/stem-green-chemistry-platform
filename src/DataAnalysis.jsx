import React, { useMemo } from 'react';
import { BarChart3, Download, Table2, Info } from 'lucide-react';

const CHART_COLORS = ['#36785A', '#C28B4F', '#527FA4', '#956E9F', '#B66B61', '#6E928F', '#8A9B58', '#7C8798'];

function csvCell(value) {
  return `"${String(value ?? '').replaceAll('"', '""')}"`;
}

function downloadMeasurements(rows) {
  const headers = ['实验组/系列', '横轴指标', '横轴单位', '横轴数值', '纵轴指标', '纵轴单位', '纵轴数值', '记录说明', '记录人', '班级', '记录时间'];
  const content = [headers, ...rows.map(row => [
    row.series_label, row.x_label, row.x_unit, row.x_value, row.y_label, row.y_unit,
    row.y_value, row.note, row.student_label, row.class_name, row.created_at
  ])].map(line => line.map(csvCell).join(',')).join('\r\n');
  const blob = new Blob(['\ufeff' + content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = '四大实验真实测量数据.csv';
  anchor.click();
  URL.revokeObjectURL(url);
}

function makeGroups(rows) {
  const groups = new Map();
  rows.forEach(row => {
    const x = Number(row.x_value);
    const y = Number(row.y_value);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const key = [row.x_label, row.x_unit, row.y_label, row.y_unit].join('::');
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        xLabel: row.x_label,
        xUnit: row.x_unit || '',
        yLabel: row.y_label,
        yUnit: row.y_unit || '',
        rows: []
      });
    }
    groups.get(key).rows.push({ ...row, xValue: x, yValue: y });
  });
  return [...groups.values()];
}

function MeasurementChart({ group }) {
  const width = 660;
  const height = 300;
  const left = 66;
  const right = 22;
  const top = 24;
  const bottom = 58;
  const chartWidth = width - left - right;
  const chartHeight = height - top - bottom;
  const allX = group.rows.map(row => row.xValue);
  const allY = group.rows.map(row => row.yValue);
  const xMinRaw = Math.min(...allX);
  const xMaxRaw = Math.max(...allX);
  const yMinRaw = Math.min(...allY);
  const yMaxRaw = Math.max(...allY);
  const xPad = xMaxRaw === xMinRaw ? Math.max(Math.abs(xMaxRaw) * 0.08, 1) : (xMaxRaw - xMinRaw) * 0.08;
  const yPad = yMaxRaw === yMinRaw ? Math.max(Math.abs(yMaxRaw) * 0.08, 1) : (yMaxRaw - yMinRaw) * 0.12;
  const xMin = xMinRaw - xPad;
  const xMax = xMaxRaw + xPad;
  const yMin = yMinRaw - yPad;
  const yMax = yMaxRaw + yPad;
  const px = value => left + ((value - xMin) / (xMax - xMin || 1)) * chartWidth;
  const py = value => top + (1 - (value - yMin) / (yMax - yMin || 1)) * chartHeight;
  const seriesMap = new Map();
  group.rows.forEach(row => {
    const name = row.series_label?.trim() || '未命名系列';
    if (!seriesMap.has(name)) seriesMap.set(name, []);
    seriesMap.get(name).push(row);
  });
  const series = [...seriesMap.entries()].map(([name, data]) => ({
    name,
    data: data.sort((a, b) => a.xValue - b.xValue)
  }));
  const tickValues = (min, max) => Array.from({ length: 5 }, (_, i) => min + (max - min) * i / 4);
  const xTicks = tickValues(xMinRaw, xMaxRaw);
  const yTicks = tickValues(yMinRaw, yMaxRaw);
  const fmt = value => Number(value.toFixed(3)).toString();

  return <article className="measurement-chart-card">
    <div className="measurement-chart-head">
      <div>
        <h4>{group.yLabel}—{group.xLabel}关系图</h4>
        <p>横轴：{group.xLabel}{group.xUnit ? `（${group.xUnit}）` : ''}；纵轴：{group.yLabel}{group.yUnit ? `（${group.yUnit}）` : ''}</p>
      </div>
      <span className="real-data-badge">真实测量数据</span>
    </div>
    <div className="measurement-svg-wrap">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${group.yLabel}与${group.xLabel}关系图`}>
        {yTicks.map((tick, index) => {
          const yy = py(tick);
          return <g key={`y-${index}`}>
            <line x1={left} x2={width - right} y1={yy} y2={yy} className="measurement-gridline" />
            <text x={left - 10} y={yy + 4} textAnchor="end" className="measurement-axis-text">{fmt(tick)}</text>
          </g>;
        })}
        <line x1={left} x2={left} y1={top} y2={height - bottom} className="measurement-axis-line" />
        <line x1={left} x2={width - right} y1={height - bottom} y2={height - bottom} className="measurement-axis-line" />
        {xTicks.map((tick, index) => {
          const xx = px(tick);
          return <g key={`x-${index}`}>
            <line x1={xx} x2={xx} y1={height - bottom} y2={height - bottom + 5} className="measurement-axis-line" />
            <text x={xx} y={height - bottom + 20} textAnchor="middle" className="measurement-axis-text">{fmt(tick)}</text>
          </g>;
        })}
        <text x={(left + width - right) / 2} y={height - 8} textAnchor="middle" className="measurement-axis-title">{group.xLabel}{group.xUnit ? `（${group.xUnit}）` : ''}</text>
        <text x={15} y={height / 2} textAnchor="middle" className="measurement-axis-title" transform={`rotate(-90 15 ${height / 2})`}>{group.yLabel}{group.yUnit ? `（${group.yUnit}）` : ''}</text>
        {series.map((item, index) => {
          const color = CHART_COLORS[index % CHART_COLORS.length];
          const path = item.data.map((point, pointIndex) => `${pointIndex === 0 ? 'M' : 'L'} ${px(point.xValue).toFixed(2)} ${py(point.yValue).toFixed(2)}`).join(' ');
          return <g key={item.name}>
            {item.data.length > 1 && <path d={path} fill="none" stroke={color} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />}
            {item.data.map((point, pointIndex) => <g key={`${item.name}-${point.id || pointIndex}`}>
              <circle cx={px(point.xValue)} cy={py(point.yValue)} r="5" fill={color} stroke="#fff" strokeWidth="2" />
              <title>{`${item.name}: ${fmt(point.xValue)} → ${fmt(point.yValue)}`}</title>
            </g>)}
          </g>;
        })}
      </svg>
    </div>
    <div className="measurement-chart-legend">
      {series.map((item, index) => <span key={item.name}><i style={{ background: CHART_COLORS[index % CHART_COLORS.length] }} />{item.name}（{item.data.length}点）</span>)}
    </div>
    <p className="measurement-chart-note">图表根据本课堂已提交的数值记录自动生成；每个点对应一条学生实测数据。只有一个数据点时显示散点，不绘制趋势线。</p>
  </article>;
}

export function DataAnalysisPanel({ rows = [], title = '实验数据表与对应图表' }) {
  const groups = useMemo(() => makeGroups(rows), [rows]);
  const sortedRows = useMemo(() => [...rows].sort((a, b) => new Date(a.created_at) - new Date(b.created_at)), [rows]);

  return <section className="measurement-analysis panel">
    <div className="measurement-analysis-head">
      <div>
        <span className="eyebrow">DATA TABLES & CHARTS</span>
        <h2>{title}</h2>
        <p>四个实验均使用同一套可自定义横轴、纵轴的数据记录表；每种指标组合自动生成对应图表。</p>
      </div>
      <div className="measurement-analysis-actions">
        <span className="measurement-count">{rows.length} 条数据</span>
        <button type="button" className="btn outline" onClick={() => downloadMeasurements(sortedRows)} disabled={!rows.length}><Download size={15}/> 导出CSV</button>
      </div>
    </div>

    {groups.length === 0 ? <div className="measurement-empty"><BarChart3 size={28}/><b>暂时还没有可绘图的数值数据</b><span>在下方数据记录表中提交至少一条横轴数值和纵轴数值后，这里会自动生成散点图；同一系列达到两个点后显示连线。</span></div> : <div className="measurement-chart-grid">{groups.map(group => <MeasurementChart key={group.key} group={group}/>)}</div>}

    <div className="measurement-table-block">
      <div className="measurement-table-title"><Table2 size={17}/><b>全班实验数据汇总表</b><span>图表与表格使用同一批真实测量记录</span></div>
      {rows.length === 0 ? <p className="muted">暂无记录。</p> : <div className="measurement-table-scroll">
        <table className="measurement-table">
          <thead><tr><th>实验组/系列</th><th>横轴指标</th><th>横轴数值</th><th>纵轴指标</th><th>纵轴数值</th><th>记录人</th><th>备注</th><th>记录时间</th></tr></thead>
          <tbody>{sortedRows.map(row => <tr key={row.id}>
            <td>{row.series_label}</td>
            <td>{row.x_label}{row.x_unit ? `（${row.x_unit}）` : ''}</td>
            <td>{row.x_value}</td>
            <td>{row.y_label}{row.y_unit ? `（${row.y_unit}）` : ''}</td>
            <td>{row.y_value}</td>
            <td>{row.student_label} · {row.class_name}</td>
            <td>{row.note || '—'}</td>
            <td>{row.created_at ? new Date(row.created_at).toLocaleString('zh-CN') : '—'}</td>
          </tr>)}</tbody>
        </table>
      </div>}
    </div>
    <div className="measurement-disclaimer"><Info size={15}/> 图表仅根据已录入的真实测量值绘制，不自动填充模拟数据。不同横轴或纵轴指标会分别生成图表；同一图表中的不同实验组/系列以不同颜色区分。</div>
  </section>;
}
