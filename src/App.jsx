import React, { useEffect, useMemo, useState } from 'react';
import {
  Leaf, FlaskConical, Users, UploadCloud, ShieldCheck, BookOpen, Play,
  Thermometer, BatteryCharging, Recycle, Droplets, Camera, CheckCircle2,
  AlertTriangle, LogIn, LogOut, RefreshCw, Download, ClipboardList,
  ChevronRight, X, ImagePlus, Activity, Radio, CircleDot, LockKeyhole, BarChart3
} from 'lucide-react';
import { supabase, isConfigured } from './supabase';
import { DataAnalysisPanel } from './DataAnalysis.jsx';

const EXPERIMENTS = [
  { id: 'fruit-battery', no: '01', field: '能源', title: '谁是最强“水果电池”？', subtitle: '不同电极与电解质对电压稳定性的探究', icon: '🍋', principle: '水果中的酸性电解质提供离子传导环境；不同金属电极的电极反应倾向不同，形成电势差。实际电压需由电压表测量。', question: '水果种类和电极组合会怎样影响开路电压及放电过程？' },
  { id: 'thermochromic', no: '02', field: '材料', title: '温致变色材料与温度指示剂', subtitle: '温度变化对配位平衡及颜色的影响', icon: '🌡️', principle: '钴(II)配合物的配位环境变化可能伴随颜色变化。氯离子浓度、水活度、温度和体系组成均会影响平衡，不能仅用温度单因素概括。', question: '在控制体系组成的条件下，温度变化与颜色变化之间有什么关系？' },
  { id: 'fruit-adsorption', no: '03', field: '环境', title: '果皮/天然材料吸附微型塑料', subtitle: '天然材料对模拟微塑料的吸附性能探究', icon: '🍊', principle: '天然材料表面可能通过静电作用、疏水作用及表面结构等影响颗粒的截留或吸附。需设置空白对照并采用一致的分离、计数方法。', question: '果皮种类、投加量和接触时间如何影响模拟颗粒的去除效果？' },
  { id: 'plastic-reuse', no: '04', field: '回收', title: '废旧塑料简易改性与环保利用', subtitle: '废旧EPS泡沫塑料的SBS增韧与资源化设计', icon: '♻️', principle: 'EPS主要成分为聚苯乙烯(PS)。SBS作为弹性体组分，可能改善共混材料的韧性；其效果受SBS牌号、相容性、分散状态和成型条件影响。', question: 'SBS在总聚合物中的质量分数变化，会怎样影响再生PS材料的外观、密度和力学表现？' }
];

const NAV = [
  ['home', '首页', Leaf], ['sim', '虚拟实验', Play], ['lab', '真实实验室', Activity],
  ['submit', '提交方案', UploadCloud], ['gallery', '成果展示', Users], ['teacher', '教师后台', ShieldCheck]
];

const EMPTY_SUBMISSION = {
  experiment_id: 'fruit-battery', student_name: '', class_name: '', title: '', objective: '',
  principle: '', materials: '', variables: '', procedure: '', expected: '', safety: '', data_plan: ''
};

// 四类实验的默认数据表横纵轴。教师和学生可以按实际实验设计修改指标名称与单位。
const MEASUREMENT_PRESETS = {
  'fruit-battery': { x_label: '放电时间', x_unit: 'min', y_label: '电压', y_unit: 'V', series_label: '柠檬-锌铜' },
  'thermochromic': { x_label: '温度', x_unit: '℃', y_label: '颜色变化等级', y_unit: '级（1–5）', series_label: '实验组1' },
  'fruit-adsorption': { x_label: '接触时间', x_unit: 'min', y_label: '去除率', y_unit: '%', series_label: '橙皮组' },
  'plastic-reuse': { x_label: 'SBS质量分数', x_unit: '%', y_label: '密度', y_unit: 'g/cm³', series_label: 'C0' }
};

function measurementDefaults(experimentId, studentLabel = '') {
  const preset = MEASUREMENT_PRESETS[experimentId] || MEASUREMENT_PRESETS['fruit-battery'];
  return { ...preset, series_label: studentLabel || preset.series_label, x_value: '', y_value: '', note: '' };
}

function Field({ label, children, hint }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}

function PageHeading({ eyebrow, title, description }) {
  return <div className="page-heading"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>;
}

function Notice({ tone = 'info', children, onClose }) {
  return <div className={`notice ${tone}`}><div>{children}</div>{onClose && <button className="icon-button" onClick={onClose} aria-label="关闭"><X size={16}/></button>}</div>;
}

function ExperimentCard({ experiment, onSelect }) {
  return <button className="experiment-card" onClick={() => onSelect(experiment.id)}>
    <div className={`experiment-art art-${experiment.id}`}><span className="exp-no">{experiment.no}</span><span className="exp-icon">{experiment.icon}</span><span className="exp-field">{experiment.field}</span></div>
    <div className="experiment-card-body"><span className="mini-label">STEM 探究实验</span><h3>{experiment.title}</h3><p>{experiment.subtitle}</p><span className="card-action">进入实验 <ChevronRight size={16}/></span></div>
  </button>;
}


const SBS_CHART_RATIOS = [0, 3, 6, 9, 12, 15];
const FLEXIBILITY_MODEL = [16, 29, 48, 66, 77, 73];
const IMPACT_MODEL = [14, 31, 55, 74, 81, 68];

function TrendChart({ title, subtitle, data, selectedRatio, unit, emptyText, fixedDomain }) {
  const width = 520;
  const height = 220;
  const left = 58;
  const right = 18;
  const top = 18;
  const bottom = 42;
  const usableWidth = width - left - right;
  const usableHeight = height - top - bottom;
  const valid = (data || []).filter(point => Number.isFinite(point.y));
  const hasData = valid.length >= 2;
  const rawMin = hasData ? Math.min(...valid.map(point => point.y)) : 0;
  const rawMax = hasData ? Math.max(...valid.map(point => point.y)) : 100;
  const padding = fixedDomain ? 0 : (rawMax - rawMin || Math.max(Math.abs(rawMax) * 0.06, 0.1)) * 0.16;
  const minY = fixedDomain ? fixedDomain[0] : rawMin - padding;
  const maxY = fixedDomain ? fixedDomain[1] : rawMax + padding;
  const x = value => left + (value / 15) * usableWidth;
  const y = value => top + (1 - (value - minY) / (maxY - minY || 1)) * usableHeight;
  const path = hasData ? valid.map((point, index) => `${index === 0 ? 'M' : 'L'} ${x(point.x).toFixed(1)} ${y(point.y).toFixed(1)}`).join(' ') : '';
  let selectedValue = null;
  if (hasData) {
    const ordered = [...valid].sort((a, b) => a.x - b.x);
    if (selectedRatio <= ordered[0].x) selectedValue = ordered[0].y;
    else if (selectedRatio >= ordered[ordered.length - 1].x) selectedValue = ordered[ordered.length - 1].y;
    else {
      for (let i = 0; i < ordered.length - 1; i++) {
        const a = ordered[i], b = ordered[i + 1];
        if (selectedRatio >= a.x && selectedRatio <= b.x) {
          const t = (selectedRatio - a.x) / (b.x - a.x);
          selectedValue = a.y + (b.y - a.y) * t;
          break;
        }
      }
    }
  }
  const ticks = fixedDomain ? [0, 25, 50, 75, 100] : (hasData ? Array.from({ length: 5 }, (_, i) => minY + (maxY - minY) * i / 4) : [0, 25, 50, 75, 100]);
  const format = value => unit.includes('g/cm') ? value.toFixed(3) : value.toFixed(0);

  return <article className="trend-card">
    <div className="trend-card-head"><div><h4>{title}</h4><p>{subtitle}</p></div><span className={hasData ? 'trend-status model' : 'trend-status pending'}>{hasData ? '动态示意' : '待录入参数'}</span></div>
    <div className="trend-chart-wrap">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${title}，横轴为SBS质量分数，当前选择${selectedRatio}%`}>
        {ticks.map((tick, index) => {
          const yy = y(tick);
          return <g key={index}><line x1={left} x2={width-right} y1={yy} y2={yy} className="chart-gridline"/><text x={left-9} y={yy+4} textAnchor="end" className="chart-axis-text">{format(tick)}</text></g>;
        })}
        <line x1={left} x2={left} y1={top} y2={height-bottom} className="chart-axis-line"/>
        <line x1={left} x2={width-right} y1={height-bottom} y2={height-bottom} className="chart-axis-line"/>
        {SBS_CHART_RATIOS.map(value => <g key={value}><line x1={x(value)} x2={x(value)} y1={height-bottom} y2={height-bottom+4} className="chart-axis-line"/><text x={x(value)} y={height-bottom+18} textAnchor="middle" className="chart-axis-text">{value}</text></g>)}
        <text x={(left + width-right)/2} y={height-5} textAnchor="middle" className="chart-axis-title">SBS占总聚合物质量分数（%）</text>
        <text x={13} y={height/2} textAnchor="middle" className="chart-axis-title" transform={`rotate(-90 13 ${height/2})`}>{unit}</text>
        {hasData && <>
          <path d={path} className="chart-line"/>
          {valid.map(point => <circle key={point.x} cx={x(point.x)} cy={y(point.y)} r="3.5" className="chart-point"/>)}
          <line x1={x(selectedRatio)} x2={x(selectedRatio)} y1={top} y2={height-bottom} className="chart-selected-line"/>
          {selectedValue !== null && <><circle cx={x(selectedRatio)} cy={y(selectedValue)} r="7" className="chart-selected-point"/><text x={Math.min(width-right-8, Math.max(left+36, x(selectedRatio)))} y={Math.max(top+12, y(selectedValue)-13)} textAnchor="middle" className="chart-selected-label">{format(selectedValue)}</text></>}
        </>}
        {!hasData && <text x={(left+width-right)/2} y={top+usableHeight/2} textAnchor="middle" className="chart-empty-text">输入两种原料密度后显示估算曲线</text>}
      </svg>
    </div>
    <div className="trend-card-foot"><span>当前配比：<b>{selectedRatio}%</b></span>{hasData && selectedValue !== null ? <span>{unit}：<b>{format(selectedValue)}</b></span> : <span>暂无可计算数据</span>}</div>
    {emptyText && <p className="trend-footnote">{emptyText}</p>}
  </article>;
}

function SbsTrendCharts({ selectedRatio }) {
  const [psDensity, setPsDensity] = useState('');
  const [sbsDensity, setSbsDensity] = useState('');
  const densityData = useMemo(() => {
    const ps = Number(psDensity);
    const sbs = Number(sbsDensity);
    if (!psDensity || !sbsDensity || !Number.isFinite(ps) || !Number.isFinite(sbs) || ps <= 0 || sbs <= 0) return [];
    // 理想体积加和模型：忽略孔隙、溶剂残留、收缩和相分离，仅作理论估算。
    return SBS_CHART_RATIOS.map(ratio => ({ x: ratio, y: 1 / (((100-ratio)/100)/ps + (ratio/100)/sbs) }));
  }, [psDensity, sbsDensity]);
  const flexibilityData = SBS_CHART_RATIOS.map((ratio, i) => ({ x: ratio, y: FLEXIBILITY_MODEL[i] }));
  const impactData = SBS_CHART_RATIOS.map((ratio, i) => ({ x: ratio, y: IMPACT_MODEL[i] }));

  return <section className="sbs-chart-section">
    <div className="sbs-chart-title"><div><span className="eyebrow">LIVE MODEL CHARTS</span><h3>SBS配比—性能趋势图</h3><p>拖动上方SBS比例滑块，三张图中的当前配比标记会同步移动。</p></div><span className="selected-ratio-pill">当前 {selectedRatio}%</span></div>
    <div className="density-parameters">
      <div><b>密度估算参数</b><small>请输入原料供应商技术资料或实测得到的密度，单位 g/cm³。</small></div>
      <div className="density-inputs">
        <label>PS密度<input type="number" min="0.01" max="10" step="0.001" value={psDensity} onChange={e => setPsDensity(e.target.value)} placeholder="例如 1.050"/></label>
        <label>SBS密度<input type="number" min="0.01" max="10" step="0.001" value={sbsDensity} onChange={e => setSbsDensity(e.target.value)} placeholder="例如 0.940"/></label>
      </div>
    </div>
    <div className="sbs-chart-grid">
      <TrendChart title="SBS比例—理论密度估算" subtitle="理想无孔共混物；需输入原料密度" data={densityData} selectedRatio={selectedRatio} unit="理论密度（g/cm³）" emptyText="此曲线不是成型EPS/PS-SBS试样的实测密度。实际密度还受泡孔、孔隙、溶剂残留和成型条件影响；请以实测值为准。"/>
      <TrendChart title="SBS比例—柔韧性假设趋势" subtitle="教学情景指数，不是材料性能预测" data={flexibilityData} selectedRatio={selectedRatio} unit="假设指数（0–100）" fixedDomain={[0,100]} emptyText="曲线仅用于提出“适量SBS可能改善柔韧性”的探究假设，指数为示意值，不是实验数据或文献数据。"/>
      <TrendChart title="SBS比例—抗冲击假设趋势" subtitle="教学情景指数，不是材料性能预测" data={impactData} selectedRatio={selectedRatio} unit="假设指数（0–100）" fixedDomain={[0,100]} emptyText="曲线仅演示可能存在配比权衡的假设；实际抗冲击表现必须用统一试样和规范测试方法测定。"/>
    </div>
    <div className="chart-legend-note"><span className="legend-solid"/>曲线为教学模型/理论估算 <span className="legend-dash"/>真实测量值应另行记录，不与模拟值混用。</div>
  </section>;
}

function SimulationLab({ onMessage }) {
  const [expId, setExpId] = useState('fruit-battery');
  const [fruit, setFruit] = useState('柠檬');
  const [electrodes, setElectrodes] = useState('锌片—铜片');
  const [temp, setTemp] = useState(25);
  const [chloride, setChloride] = useState('中');
  const [peel, setPeel] = useState('橙皮');
  const [dose, setDose] = useState(1.0);
  const [time, setTime] = useState(20);
  const [sbs, setSbs] = useState(6);
  const [simulated, setSimulated] = useState(false);
  const experiment = EXPERIMENTS.find(e => e.id === expId);

  const simulationResult = useMemo(() => {
    if (expId === 'fruit-battery') {
      const fruitFactor = { '柠檬': 3, '橙子': 2, '苹果': 1, '葡萄柚': 2 }[fruit];
      const electrodeFactor = { '锌片—铜片': 3, '铁片—铜片': 2, '铝片—铜片': 2 }[electrodes];
      return { label: fruitFactor + electrodeFactor >= 5 ? '相对较高的电势差趋势' : fruitFactor + electrodeFactor >= 4 ? '中等电势差趋势' : '相对较低的电势差趋势', note: '该结果仅为变量关系示意。水果成熟度、接触面积、电极表面状态和内阻都会影响实测值；请使用电压表记录真实电压。' };
    }
    if (expId === 'thermochromic') {
      const tempBand = temp < 20 ? '较低温区' : temp < 38 ? '中间温区' : '较高温区';
      const color = chloride === '低' ? (temp < 30 ? '偏粉红的示意色' : '粉紫色示意') : chloride === '高' ? (temp < 30 ? '紫蓝色示意' : '偏蓝色示意') : (temp < 20 ? '偏粉红的示意色' : temp < 38 ? '紫色过渡示意' : '偏蓝色示意');
      return { label: `${tempBand} · ${color}`, note: '仅为配位平衡教学示意，不是氯化钴凝胶的标定曲线。实际颜色取决于氯离子浓度、水活度、配比、凝胶状态及温度，应在教师审核下观察真实样品。' };
    }
    if (expId === 'fruit-adsorption') {
      const factor = Math.min(1, (dose / 2.5) * (1 - Math.exp(-time / 25)) * (peel === '柚子皮' ? 0.88 : peel === '香蕉皮' ? 0.78 : 0.82));
      return { label: factor > 0.65 ? '示意去除趋势：较明显' : factor > 0.35 ? '示意去除趋势：中等' : '示意去除趋势：较弱', note: '此处只展示“投加量和接触时间增加时，去除趋势可能变化”的定性模型，不输出伪造的吸附率。真实结果需通过统一取样、过滤和颗粒计数获得。' };
    }
    const response = sbs <= 3 ? '增韧组分较少，改善可能有限' : sbs <= 9 ? '可能出现较明显的韧性改善区间' : sbs <= 12 ? '需关注柔韧性与刚性之间的权衡' : '需重点检查相分离、表面缺陷及刚性下降';
    return { label: response, note: '这是帮助提出假设的概念模型，不是实测性能或保证的最佳配方。请依据实际SBS牌号、溶解/分散情况、成型条件和重复测试结果判断。' };
  }, [expId, fruit, electrodes, temp, chloride, peel, dose, time, sbs]);

  useEffect(() => setSimulated(false), [expId, fruit, electrodes, temp, chloride, peel, dose, time, sbs]);

  return <section className="page-section">
    <PageHeading eyebrow="VIRTUAL EXPERIMENT" title="虚拟实验模拟台" description="先在线调整变量、形成预测，再到真实实验中验证。所有模拟输出均明确标记为教学示意，不替代实测数据。"/>
    <div className="sim-layout">
      <div className="panel sim-selector"><h3>选择实验主题</h3>{EXPERIMENTS.map(e => <button key={e.id} className={expId === e.id ? 'sim-choice active' : 'sim-choice'} onClick={() => setExpId(e.id)}><span>{e.icon}</span><div><b>{e.title}</b><small>{e.field} · {e.no}</small></div><ChevronRight size={16}/></button>)}</div>
      <div className="panel sim-workspace">
        <div className="panel-header"><div><span className="eyebrow">INTERACTIVE MODEL</span><h2>{experiment.title}</h2><p>{experiment.question}</p></div><span className="sim-badge">模拟实验</span></div>
        <div className="sim-controls">
          {expId === 'fruit-battery' && <>
            <Field label="水果种类"><select value={fruit} onChange={e => setFruit(e.target.value)}>{['柠檬','橙子','苹果','葡萄柚'].map(x => <option key={x}>{x}</option>)}</select></Field>
            <Field label="电极组合"><select value={electrodes} onChange={e => setElectrodes(e.target.value)}>{['锌片—铜片','铁片—铜片','铝片—铜片'].map(x => <option key={x}>{x}</option>)}</select></Field>
            <div className="model-illustration"><span className="fruit-emoji">{fruit === '柠檬' ? '🍋' : fruit === '橙子' ? '🍊' : fruit === '苹果' ? '🍎' : '🍈'}</span><span className="wire-line"/><span className="meter">V</span><span className="electrode-label">{electrodes}</span></div>
          </>}
          {expId === 'thermochromic' && <>
            <Field label={`模拟温度：${temp} ℃`}><input type="range" min="10" max="60" step="1" value={temp} onChange={e => setTemp(Number(e.target.value))}/></Field>
            <Field label="氯离子相对水平（概念变量）"><select value={chloride} onChange={e => setChloride(e.target.value)}><option>低</option><option>中</option><option>高</option></select></Field>
            <div className="thermo-display"><div className={`thermo-orb ${temp < 20 ? 'pink' : temp < 38 ? 'purple' : 'blue'}`}/><div><b>{temp} ℃</b><small>颜色状态仅作概念示意</small></div></div>
          </>}
          {expId === 'fruit-adsorption' && <>
            <Field label="天然材料"><select value={peel} onChange={e => setPeel(e.target.value)}>{['橙皮','柚子皮','香蕉皮'].map(x => <option key={x}>{x}</option>)}</select></Field>
            <Field label={`材料投加量：${dose.toFixed(1)} g`}><input type="range" min="0.2" max="2.5" step="0.1" value={dose} onChange={e => setDose(Number(e.target.value))}/></Field>
            <Field label={`接触时间：${time} min`}><input type="range" min="5" max="60" step="5" value={time} onChange={e => setTime(Number(e.target.value))}/></Field>
          </>}
          {expId === 'plastic-reuse' && <>
            <Field label={`SBS占总聚合物质量分数：${sbs}%`}><input type="range" min="0" max="15" step="1" value={sbs} onChange={e => setSbs(Number(e.target.value))}/></Field>
            <div className="ratio-chips">{[0,3,6,9,12,15].map(v => <button key={v} className={sbs === v ? 'selected' : ''} onClick={() => setSbs(v)}>{v}%</button>)}</div>
            <div className="polymer-bars"><div><span>PS基体</span><div className="bar"><i style={{width: `${100-sbs}%`}}/></div><b>{100-sbs}%</b></div><div><span>SBS组分</span><div className="bar sbs"><i style={{width: `${sbs*5}%`}}/></div><b>{sbs}%</b></div></div>
          </>}
        </div>
        <div className="sim-result"><span className="result-kicker"><Activity size={15}/> 模型输出 · 定性趋势</span><h3>{simulated ? simulationResult.label : '调整变量后，点击“运行模拟”查看趋势'}</h3><p>{simulated ? simulationResult.note : '请注意：虚拟模拟帮助建立假设，不能当作实验测量数据或直接用于结论。'}</p><button className="btn primary" onClick={() => setSimulated(true)}><Play size={16}/> 运行模拟</button></div>
        {expId === 'plastic-reuse' && <SbsTrendCharts selectedRatio={sbs} />}
        <div className="concept-note"><BookOpen size={17}/><p><b>对应科学问题：</b>{experiment.principle}</p></div>
      </div>
    </div>
  </section>;
}

function RealLab({ message, setMessage }) {
  const [code, setCode] = useState('');
  const [student, setStudent] = useState('');
  const [className, setClassName] = useState('');
  const [room, setRoom] = useState(null);
  const [entries, setEntries] = useState([]);
  const [measurements, setMeasurements] = useState([]);
  const [measurementForm, setMeasurementForm] = useState(measurementDefaults('fruit-battery'));
  const [stage, setStage] = useState('准备与安全检查');
  const [observation, setObservation] = useState('');
  const [value, setValue] = useState('');
  const [unit, setUnit] = useState('');
  const [photo, setPhoto] = useState(null);
  const [busy, setBusy] = useState(false);
  const [measurementBusy, setMeasurementBusy] = useState(false);

  const loadEntries = async (sessionId) => {
    if (!supabase) return;
    const { data, error } = await supabase.from('lab_entries').select('id,student_label,class_name,stage,observation,measured_value,unit,created_at').eq('session_id', sessionId).order('created_at', { ascending: true });
    if (error) { setMessage(`读取实验记录失败：${error.message}`); return; }
    const baseRows = data || [];
    if (baseRows.length === 0) { setEntries([]); return; }
    const { data: mediaRows } = await supabase.from('lab_media').select('id,entry_id,file_path,file_name').in('entry_id', baseRows.map(row => row.id));
    const mediaWithUrls = await Promise.all((mediaRows || []).map(async media => {
      const { data: signed } = await supabase.storage.from('lab-media').createSignedUrl(media.file_path, 1800);
      return { ...media, signedUrl: signed?.signedUrl || '' };
    }));
    setEntries(baseRows.map(row => ({ ...row, media: mediaWithUrls.filter(media => media.entry_id === row.id) })));
  };

  const loadMeasurements = async (sessionId) => {
    if (!supabase) return;
    const { data, error } = await supabase.from('lab_measurements')
      .select('id,session_id,student_label,class_name,series_label,x_label,x_unit,x_value,y_label,y_unit,y_value,note,created_at')
      .eq('session_id', sessionId).order('created_at', { ascending: true });
    if (error) { setMessage(`读取实验数据表失败：${error.message}`); return; }
    setMeasurements(data || []);
  };

  const joinRoom = async (e) => {
    e.preventDefault(); setMessage('');
    if (!supabase) return setMessage('平台尚未连接数据库。');
    if (!code.trim() || !student.trim() || !className.trim()) return setMessage('请填写课堂邀请码、姓名或小组名、班级。');
    setBusy(true);
    const { data: authData } = await supabase.auth.getSession();
    if (!authData.session) {
      const { error: authError } = await supabase.auth.signInAnonymously();
      if (authError) { setBusy(false); return setMessage(`匿名课堂身份创建失败：${authError.message}。请教师检查 Supabase Auth 是否启用了 Anonymous Sign-Ins。`); }
    }
    const { data, error } = await supabase.rpc('join_lab_room', {
      p_room_code: code.trim().toUpperCase(),
      p_student_label: student.trim(),
      p_class_name: className.trim()
    });
    setBusy(false);
    const joinedRoom = Array.isArray(data) ? data[0] : data;
    if (error || !joinedRoom) return setMessage(error ? `加入失败：${error.message}` : '没有找到开放中的实验室，请核对邀请码或联系教师。');
    setRoom(joinedRoom);
    setMeasurementForm(measurementDefaults(joinedRoom.experiment_id, student.trim()));
    await Promise.all([loadEntries(joinedRoom.id), loadMeasurements(joinedRoom.id)]);
  };

  useEffect(() => {
    if (!room || !supabase) return;
    const channel = supabase.channel(`lab-entries-${room.id}`).on('postgres_changes', { event: '*', schema: 'public', table: 'lab_entries', filter: `session_id=eq.${room.id}` }, () => loadEntries(room.id)).subscribe();
    const mediaChannel = supabase.channel(`lab-media-${room.id}`).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'lab_media' }, () => loadEntries(room.id)).subscribe();
    const measurementChannel = supabase.channel(`lab-measurements-${room.id}`).on('postgres_changes', { event: '*', schema: 'public', table: 'lab_measurements', filter: `session_id=eq.${room.id}` }, () => loadMeasurements(room.id)).subscribe();
    const sessionChannel = supabase.channel(`lab-session-${room.id}`).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'lab_sessions', filter: `id=eq.${room.id}` }, payload => setRoom(payload.new)).subscribe();
    return () => { supabase.removeChannel(channel); supabase.removeChannel(mediaChannel); supabase.removeChannel(measurementChannel); supabase.removeChannel(sessionChannel); };
  }, [room?.id]);

  const addEntry = async (e) => {
    e.preventDefault(); setMessage('');
    if (!room?.is_open) return setMessage('该实验室已关闭，无法继续提交。');
    if (!observation.trim()) return setMessage('请先填写实验观察或操作记录。');
    if (photo && photo.size > 8 * 1024 * 1024) return setMessage('实验照片不能超过8 MB，请压缩后重新选择。');
    setBusy(true);
    const { data, error } = await supabase.from('lab_entries').insert({ session_id: room.id, student_label: student.trim(), class_name: className.trim(), stage, observation: observation.trim(), measured_value: value === '' ? null : Number(value), unit: unit.trim() }).select('id').single();
    if (error) { setBusy(false); return setMessage(`提交记录失败：${error.message}`); }
    if (photo) {
      const safe = photo.name.replace(/[^\w.\-\u4e00-\u9fa5]/g, '_');
      const path = `${data.id}/${Date.now()}_${safe}`;
      const { error: uploadError } = await supabase.storage.from('lab-media').upload(path, photo, { upsert: false, cacheControl: '3600' });
      if (!uploadError) {
        const { error: metaError } = await supabase.from('lab_media').insert({ entry_id: data.id, file_path: path, file_name: photo.name, mime_type: photo.type || 'image/jpeg' });
        if (metaError) setMessage(`记录已提交，但图片信息保存失败：${metaError.message}`);
      } else setMessage(`记录已提交，但图片上传失败：${uploadError.message}`);
    }
    setObservation(''); setValue(''); setUnit(''); setPhoto(null); setBusy(false);
    await loadEntries(room.id);
  };

  const setMeasurementField = (key, nextValue) => setMeasurementForm(old => ({ ...old, [key]: nextValue }));
  const addMeasurement = async (e) => {
    e.preventDefault();
    if (!room?.is_open) return setMessage('该实验室已关闭，无法继续提交数据。');
    const xValue = Number(measurementForm.x_value);
    const yValue = Number(measurementForm.y_value);
    if (!measurementForm.x_label.trim() || !measurementForm.y_label.trim() || !measurementForm.series_label.trim()) return setMessage('请填写系列名称、横轴指标和纵轴指标。');
    if (measurementForm.x_value === '' || measurementForm.y_value === '' || !Number.isFinite(xValue) || !Number.isFinite(yValue)) return setMessage('横轴和纵轴都必须填写有效数字。');
    setMeasurementBusy(true);
    const { error } = await supabase.from('lab_measurements').insert({
      session_id: room.id,
      experiment_id: room.experiment_id,
      student_label: student.trim(),
      class_name: className.trim(),
      series_label: measurementForm.series_label.trim(),
      x_label: measurementForm.x_label.trim(),
      x_unit: measurementForm.x_unit.trim(),
      x_value: xValue,
      y_label: measurementForm.y_label.trim(),
      y_unit: measurementForm.y_unit.trim(),
      y_value: yValue,
      note: measurementForm.note.trim()
    });
    setMeasurementBusy(false);
    if (error) return setMessage(`数据保存失败：${error.message}`);
    const preset = MEASUREMENT_PRESETS[room.experiment_id] || MEASUREMENT_PRESETS['fruit-battery'];
    setMeasurementForm(old => ({ ...old, ...preset, series_label: old.series_label, x_value: '', y_value: '', note: '' }));
    setMessage('真实测量数据已保存，并同步到课堂数据表和图表。');
    await loadMeasurements(room.id);
  };

  if (room) {
    const experiment = EXPERIMENTS.find(x => x.id === room.experiment_id);
    return <section className="page-section">
      <PageHeading eyebrow="LIVE EXPERIMENT ROOM" title="真实实验记录室" description="在实验现场逐步记录操作、现象与测量数据；同一课堂邀请码中的成员可以实时查看记录。"/>
      <div className="room-heading panel"><div><span className="live-dot"/> <b>{room.title}</b><p>{experiment?.title} · 邀请码：<strong>{room.room_code}</strong></p></div><span className={room.is_open ? 'room-status open' : 'room-status closed'}>{room.is_open ? '实验室开放中' : '实验室已关闭'}</span></div>
      {!room.is_open && <Notice tone="warning">教师已关闭本实验室。历史记录仍可查看，但不能继续提交。</Notice>}
      <div className="room-grid">
        <form className="panel record-form" onSubmit={addEntry}>
          <h2>记录一次真实操作</h2>
          <p className="muted">建议使用小组名称或编号，避免公开不必要的个人信息。</p>
          <Field label="当前操作环节"><select value={stage} onChange={e => setStage(e.target.value)}>{['准备与安全检查','材料称量','实验操作','现象观察','数据测量','结果分析','作品展示'].map(x => <option key={x}>{x}</option>)}</select></Field>
          <Field label="实验观察与操作记录 *"><textarea rows="5" value={observation} onChange={e => setObservation(e.target.value)} placeholder="记录做了什么、观察到什么现象，以及是否出现异常……" required/></Field>
          <div className="form-grid two"><Field label="测量数值（选填）"><input type="number" step="any" value={value} onChange={e => setValue(e.target.value)} placeholder="例如 1.25"/></Field><Field label="单位（选填）"><input value={unit} onChange={e => setUnit(e.target.value)} placeholder="例如 V、g、mm"/></Field></div>
          <label className="upload-zone small-upload"><ImagePlus size={23}/><b>{photo ? photo.name : '上传实验过程照片（选填）'}</b><small>仅支持 JPG、PNG，单张不超过 8 MB</small><input type="file" accept="image/png,image/jpeg" onChange={e => setPhoto(e.target.files?.[0] || null)}/></label>
          <button className="btn primary full" disabled={busy || !room.is_open}>{busy ? '提交中…' : '提交并同步给课堂'} <Radio size={16}/></button>
          <p className="privacy-note"><LockKeyhole size={13}/> 仅在开放的课堂邀请码内展示；请勿上传人脸或个人敏感信息。</p>
        </form>
        <div className="panel live-feed"><div className="feed-header"><div><h2>课堂实时记录</h2><p className="muted">新记录自动出现在这里</p></div><span className="live-pill"><i/> LIVE</span></div>
          {entries.length === 0 ? <div className="empty-feed"><Activity size={30}/><b>还没有实验记录</b><span>提交第一条记录，开启课堂协作。</span></div> : <div className="entry-list">{entries.map((item, index) => <article className="entry-card" key={item.id}><div className="entry-meta"><b>{item.student_label}</b><span>{item.class_name}</span><time>{new Date(item.created_at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}</time></div><span className="stage-pill">{item.stage}</span><p>{item.observation}</p>{item.measured_value !== null && <strong className="measured">{item.measured_value} {item.unit || ''}</strong>}{item.media?.filter(m => m.signedUrl).map(m => <a className="entry-photo" href={m.signedUrl} target="_blank" rel="noreferrer" key={m.id}><img src={m.signedUrl} alt={m.file_name}/><span>{m.file_name}</span></a>)}</article>)}</div>}
        </div>
      </div>
      <div className="panel measurement-input-panel">
        <div className="measurement-input-heading"><div><span className="eyebrow">STRUCTURED DATA ENTRY</span><h2>实验数据表：录入一组测量值</h2><p className="muted">按实验主题预填指标，也可以根据本组数据表修改横轴和纵轴名称。提交后自动生成对应图表。</p></div><span className="real-data-badge">真实测量记录</span></div>
        <form className="measurement-input-grid" onSubmit={addMeasurement}>
          <Field label="实验组 / 对比系列" hint="例如：柠檬-锌铜、橙皮组、C6、对照组"><input value={measurementForm.series_label} onChange={e => setMeasurementField('series_label', e.target.value)} required/></Field>
          <Field label="横轴指标名称"><input value={measurementForm.x_label} onChange={e => setMeasurementField('x_label', e.target.value)} required/></Field>
          <Field label="横轴单位"><input value={measurementForm.x_unit} onChange={e => setMeasurementField('x_unit', e.target.value)} placeholder="min、℃、g、% 等"/></Field>
          <Field label="横轴实测数值"><input type="number" step="any" value={measurementForm.x_value} onChange={e => setMeasurementField('x_value', e.target.value)} required placeholder="输入实际记录值"/></Field>
          <Field label="纵轴指标名称"><input value={measurementForm.y_label} onChange={e => setMeasurementField('y_label', e.target.value)} required/></Field>
          <Field label="纵轴单位"><input value={measurementForm.y_unit} onChange={e => setMeasurementField('y_unit', e.target.value)} placeholder="V、%、g/cm³、分等"/></Field>
          <Field label="纵轴实测数值"><input type="number" step="any" value={measurementForm.y_value} onChange={e => setMeasurementField('y_value', e.target.value)} required placeholder="输入实际记录值"/></Field>
          <Field label="备注（选填）"><input value={measurementForm.note} onChange={e => setMeasurementField('note', e.target.value)} placeholder="样品状态、测量条件或异常说明"/></Field>
          <div className="measurement-submit-wrap"><button className="btn primary" disabled={measurementBusy || !room.is_open}>{measurementBusy ? '正在保存…' : '保存数据并更新图表'} <BarChart3 size={16}/></button><small>仅保存你实际测得的数据；不要把模拟值填入真实数据表。</small></div>
        </form>
        <div className="measurement-template-hint"><b>本实验推荐记录方式：</b>{room.experiment_id === 'fruit-battery' ? '以放电时间（min）为横轴、电压（V）为纵轴；不同水果或电极组合用不同系列名称。' : room.experiment_id === 'thermochromic' ? '以温度（℃）为横轴、颜色变化等级（1–5）为纵轴；等级应先制定统一观察标准，并在备注中说明。' : room.experiment_id === 'fruit-adsorption' ? '可分别建立“接触时间—去除率”或“吸附材料投加量—去除率”数据表；不同果皮或对照组用不同系列名称。' : '可分别建立“SBS质量分数—密度”“SBS质量分数—柔韧性评分”“SBS质量分数—冲击测试指标”数据表；每种纵轴指标会自动生成独立图表。'}</div>
      </div>
      <DataAnalysisPanel rows={measurements} title="本课堂全部实验数据表与对应图表" />
      <button className="btn outline back-button" onClick={() => { setRoom(null); setEntries([]); setMeasurements([]); }}>退出当前实验室</button>
    </section>;
  }

  return <section className="page-section narrow">
    <PageHeading eyebrow="REAL-WORLD EXPERIMENT" title="加入真实实验室" description="教师创建课堂实验室后，会提供一个邀请码。学生无需注册，输入邀请码、姓名或小组名称和班级即可加入。"/>
    <form className="panel join-card" onSubmit={joinRoom}>
      <div className="join-icon"><Radio size={28}/></div>
      <h2>输入课堂邀请码</h2>
      <p className="muted">邀请码由教师在管理后台创建并发放。</p>
      <Field label="课堂邀请码"><input value={code} onChange={e => setCode(e.target.value.toUpperCase())} placeholder="例如：A7K9M2QF" maxLength={8} required/></Field>
      <Field label="姓名或小组名称"><input value={student} onChange={e => setStudent(e.target.value)} placeholder="建议使用第一组、第二组等" required/></Field>
      <Field label="班级"><input value={className} onChange={e => setClassName(e.target.value)} placeholder="例如：高一（2）班" required/></Field>
      <button className="btn primary full" disabled={busy}>{busy ? '正在加入…' : '进入真实实验室'} <ChevronRight size={17}/></button>
    </form>
    <Notice tone="safety"><b>实验安全说明：</b>在线记录和实时共享不能替代教师现场指导。涉及乙酸乙酯、氯化钴等需特别管理的材料时，必须在学校批准的实验条件下，由教师进行风险评估和现场监管。</Notice>
  </section>;
}

function SubmissionForm({ setMessage }) {
  const [form, setForm] = useState(EMPTY_SUBMISSION);
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (key, val) => setForm(old => ({ ...old, [key]: val }));
  const submit = async e => {
    e.preventDefault(); setMessage('');
    if (!supabase) return setMessage('平台尚未连接数据库。');
    if (file && file.size > 15 * 1024 * 1024) return setMessage('附件不能超过15 MB。');
    setBusy(true);
    const id = crypto.randomUUID();
    const { error } = await supabase.from('submissions').insert({ ...form, id, status: 'pending' });
    if (error) { setBusy(false); return setMessage(`提交失败：${error.message}`); }
    if (file) {
      const safe = file.name.replace(/[^\w.\-\u4e00-\u9fa5]/g, '_');
      const path = `${id}/${Date.now()}_${safe}`;
      const { error: uploadError } = await supabase.storage.from('experiment-files').upload(path, file, { upsert: false });
      if (!uploadError) {
        const { error: metaError } = await supabase.from('submission_files').insert({ submission_id: id, file_path: path, file_name: file.name, file_size: file.size, mime_type: file.type || 'application/octet-stream' });
        if (metaError) setMessage(`方案已提交，但附件记录失败：${metaError.message}`);
      } else setMessage(`方案已提交，但附件上传失败：${uploadError.message}`);
    }
    setForm(EMPTY_SUBMISSION); setFile(null); setBusy(false);
    setMessage('提交成功！目前为待教师审核状态，审核通过后才会进入公开展示。');
  };
  return <section className="page-section narrow"><PageHeading eyebrow="SUBMIT YOUR IDEA" title="提交个人实验方案" description="在线填写完整方案，可附加 Word、PDF 或实验设计图片。教师审核通过后才会公开。"/>
    <form className="panel submission-form" onSubmit={submit}>
      <div className="form-section-title"><span>01</span><div><b>基本信息</b><small>每位学生独立填写</small></div></div>
      <div className="form-grid two"><Field label="姓名"><input required value={form.student_name} onChange={e => set('student_name', e.target.value)}/></Field><Field label="班级"><input required value={form.class_name} onChange={e => set('class_name', e.target.value)}/></Field></div>
      <Field label="实验主题"><select value={form.experiment_id} onChange={e => set('experiment_id', e.target.value)}>{EXPERIMENTS.map(x => <option key={x.id} value={x.id}>{x.no} · {x.title}</option>)}</select></Field>
      <Field label="方案名称"><input required value={form.title} onChange={e => set('title', e.target.value)} placeholder="请填写方案标题"/></Field>
      <div className="form-section-title"><span>02</span><div><b>实验设计内容</b><small>请按要求说明设计依据与实施细节</small></div></div>
      <Field label="实验目的与探究问题"><textarea required rows="3" value={form.objective} onChange={e => set('objective', e.target.value)}/></Field>
      <Field label="实验原理"><textarea rows="3" value={form.principle} onChange={e => set('principle', e.target.value)}/></Field>
      <Field label="材料与器材"><textarea rows="3" value={form.materials} onChange={e => set('materials', e.target.value)}/></Field>
      <Field label="变量控制与对照设计"><textarea rows="3" value={form.variables} onChange={e => set('variables', e.target.value)}/></Field>
      <Field label="实验步骤"><textarea required rows="5" value={form.procedure} onChange={e => set('procedure', e.target.value)}/></Field>
      <Field label="预期现象与结果"><textarea rows="3" value={form.expected} onChange={e => set('expected', e.target.value)}/></Field>
      <Field label="安全措施及废弃物处理"><textarea rows="3" value={form.safety} onChange={e => set('safety', e.target.value)}/></Field>
      <Field label="数据记录与评价计划"><textarea rows="3" value={form.data_plan} onChange={e => set('data_plan', e.target.value)}/></Field>
      <div className="form-section-title"><span>03</span><div><b>上传附件</b><small>可选，单个文件不超过15 MB</small></div></div>
      <label className="upload-zone"><ImagePlus size={26}/><b>{file ? file.name : '选择 Word、PDF、Excel 或图片'}</b><small>PDF / DOC / DOCX / XLS / XLSX / PNG / JPG</small><input type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg" onChange={e => setFile(e.target.files?.[0] || null)}/></label>
      <label className="checkline"><input type="checkbox" required/> 我确认方案内容由本人或本组设计，并理解需经教师审核后才能公开。</label>
      <button className="btn primary full" disabled={busy}>{busy ? '提交中…' : '提交实验方案'} <UploadCloud size={16}/></button>
    </form>
  </section>;
}

function Gallery({ setMessage }) {
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    if (!supabase) { setBusy(false); return; }
    const load = async () => { const { data, error } = await supabase.from('submissions').select('id,experiment_id,class_name,title,objective,principle,materials,variables,procedure,expected,safety,data_plan,created_at').eq('status', 'approved').order('created_at', { ascending: false }); if (!error) setRows(data || []); else setMessage(`展示墙读取失败：${error.message}`); setBusy(false); };
    load();
    const channel = supabase.channel('approved-submissions-live').on('postgres_changes', { event: '*', schema: 'public', table: 'submissions' }, load).subscribe();
    return () => supabase.removeChannel(channel);
  }, []);
  return <section className="page-section"><PageHeading eyebrow="CLASSROOM SHOWCASE" title="审核通过的探究成果" description="这里展示经教师审核公开的实验方案；真实实验的动态记录请进入对应课堂邀请码。"/>
    {busy ? <div className="empty-state">正在加载…</div> : rows.length === 0 ? <div className="empty-state"><ClipboardList size={34}/><b>暂时还没有公开方案</b><span>等待教师审核通过第一份作品。</span></div> : <div className="gallery-grid">{rows.map(r => <article className="panel gallery-card" key={r.id}><span className="stage-pill">{EXPERIMENTS.find(e => e.id === r.experiment_id)?.field || '探究'}</span><h3>{r.title}</h3><p className="muted">{r.class_name} · {new Date(r.created_at).toLocaleDateString('zh-CN')}</p><b>探究目的</b><p>{r.objective}</p><details><summary>查看完整方案</summary>{[['实验原理',r.principle],['材料器材',r.materials],['变量控制',r.variables],['实验步骤',r.procedure],['预期结果',r.expected],['安全措施',r.safety],['数据评价',r.data_plan]].filter(x => x[1]).map(([k,v]) => <p key={k}><strong>{k}：</strong>{v}</p>)}</details></article>)}</div>}
  </section>;
}

function TeacherPanel({ session, setMessage }) {
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [rows, setRows] = useState([]); const [rooms, setRooms] = useState([]); const [filter, setFilter] = useState('pending');
  const [review, setReview] = useState({}); const [score, setScore] = useState({}); const [roomTitle, setRoomTitle] = useState(''); const [roomExp, setRoomExp] = useState('fruit-battery'); const [busy, setBusy] = useState(false);
  const [viewingRoom, setViewingRoom] = useState(null); const [viewingEntries, setViewingEntries] = useState([]); const [viewingMeasurements, setViewingMeasurements] = useState([]);
  const isTeacherSession = Boolean(session && session.user && session.user.is_anonymous !== true);
  const load = async () => {
    if (!supabase || !session) return;
    setBusy(true);
    const [subRes, roomRes] = await Promise.all([
      supabase.from('submissions').select('*').order('created_at', { ascending: false }),
      supabase.from('lab_sessions').select('*').order('created_at', { ascending: false })
    ]);
    if (subRes.error) setMessage(`方案读取失败：${subRes.error.message}`); else setRows(subRes.data || []);
    if (roomRes.error && !String(roomRes.error.message).includes('lab_sessions')) setMessage(`实验室读取失败：${roomRes.error.message}`); else setRooms(roomRes.data || []);
    setBusy(false);
  };
  useEffect(() => { if (session) load(); }, [session]);
  const loadRoomEntries = async roomId => {
    const { data, error } = await supabase.from('lab_entries').select('*').eq('session_id', roomId).order('created_at', { ascending: true });
    if (error) { setMessage(`读取课堂记录失败：${error.message}`); return; }
    const baseRows = data || [];
    let mediaWithUrls = [];
    if (baseRows.length) {
      const { data: mediaRows } = await supabase.from('lab_media').select('id,entry_id,file_path,file_name').in('entry_id', baseRows.map(row => row.id));
      mediaWithUrls = await Promise.all((mediaRows || []).map(async media => {
        const { data: signed } = await supabase.storage.from('lab-media').createSignedUrl(media.file_path, 1800);
        return { ...media, signedUrl: signed?.signedUrl || '' };
      }));
    }
    setViewingEntries(baseRows.map(row => ({ ...row, media: mediaWithUrls.filter(media => media.entry_id === row.id) })));
    const { data: measurementRows, error: measurementError } = await supabase.from('lab_measurements')
      .select('id,session_id,student_label,class_name,series_label,x_label,x_unit,x_value,y_label,y_unit,y_value,note,created_at')
      .eq('session_id', roomId).order('created_at', { ascending: true });
    if (measurementError) setMessage(`读取课堂图表数据失败：${measurementError.message}`);
    else setViewingMeasurements(measurementRows || []);
  };
  useEffect(() => {
    if (!viewingRoom || !supabase) return;
    loadRoomEntries(viewingRoom.id);
    const channel = supabase.channel(`teacher-room-${viewingRoom.id}`).on('postgres_changes', { event: '*', schema: 'public', table: 'lab_entries', filter: `session_id=eq.${viewingRoom.id}` }, () => loadRoomEntries(viewingRoom.id)).subscribe();
    const measurementChannel = supabase.channel(`teacher-measurements-${viewingRoom.id}`).on('postgres_changes', { event: '*', schema: 'public', table: 'lab_measurements', filter: `session_id=eq.${viewingRoom.id}` }, () => loadRoomEntries(viewingRoom.id)).subscribe();
    return () => { supabase.removeChannel(channel); supabase.removeChannel(measurementChannel); };
  }, [viewingRoom?.id]);
  const login = async e => { e.preventDefault(); if (!supabase) return setMessage('当前网页未配置 Supabase，请检查 GitHub Actions Secrets。'); const { error } = await supabase.auth.signInWithPassword({ email, password }); if (error) setMessage(`登录失败：${error.message}`); else setMessage('教师登录成功。'); };
  const changeStatus = async (row, status) => {
    const payload = { status, reviewed_at: new Date().toISOString(), reviewed_by: session.user.id, review_feedback: review[row.id] || '', review_score: score[row.id] === '' || score[row.id] == null ? null : Number(score[row.id]) };
    const { error } = await supabase.from('submissions').update(payload).eq('id', row.id);
    if (error) setMessage(`审核操作失败：${error.message}`); else { setMessage(status === 'approved' ? '方案已审核通过并公开。' : '已退回修改，建议教师通过课堂或班级渠道告知学生修改意见。'); load(); }
  };
  const createRoom = async e => {
    e.preventDefault();
    if (!roomTitle.trim()) return setMessage('请填写实验室名称。');
    const roomCode = Array.from(crypto.getRandomValues(new Uint8Array(5))).map(n => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n % 32]).join('');
    const { data, error } = await supabase.from('lab_sessions').insert({ room_code: roomCode, title: roomTitle.trim(), experiment_id: roomExp, is_open: true, created_by: session.user.id }).select().single();
    if (error) setMessage(`创建实验室失败：${error.message}`); else { setMessage(`实验室已创建，邀请码：${data.room_code}`); setRoomTitle(''); load(); }
  };
  const closeRoom = async room => {
    const { error } = await supabase.from('lab_sessions').update({ is_open: false, closed_at: new Date().toISOString() }).eq('id', room.id);
    if (error) setMessage(`关闭实验室失败：${error.message}`); else { setMessage(`实验室 ${room.room_code} 已关闭。`); load(); }
  };
  const filtered = filter === 'all' ? rows : rows.filter(r => r.status === filter);
  const counts = { pending: rows.filter(r => r.status === 'pending').length, approved: rows.filter(r => r.status === 'approved').length, rejected: rows.filter(r => r.status === 'rejected').length };

  if (!isTeacherSession) return <section className="page-section narrow"><PageHeading eyebrow="TEACHER WORKSPACE" title="教师管理后台" description="教师登录后审核方案、查看课堂实验记录并创建实时实验室。"/>{session?.user?.is_anonymous && <Notice tone="warning">当前浏览器使用的是学生匿名课堂身份。请使用教师邮箱和密码登录管理账号。</Notice>}<form className="panel login-card" onSubmit={login}><div className="login-icon"><ShieldCheck size={26}/></div><h2>教师账号登录</h2><p className="muted">使用你在 Supabase Authentication 中创建并加入 admin_users 的邮箱和密码。</p><Field label="教师邮箱"><input type="email" value={email} onChange={e => setEmail(e.target.value)} required/></Field><Field label="登录密码"><input type="password" value={password} onChange={e => setPassword(e.target.value)} required/></Field><button className="btn primary full"><LogIn size={16}/> 登录管理后台</button></form></section>;

  return <section className="page-section"><PageHeading eyebrow="TEACHER WORKSPACE" title="教师管理后台" description="集中审核学生方案、创建课堂实时实验室，并管理实验进展。"/>
    <div className="teacher-toolbar panel"><div><b>{session.user.email}</b><small>教师管理员已登录</small></div><div className="toolbar-buttons"><button className="btn outline" onClick={load}><RefreshCw size={15}/> 刷新</button><button className="btn outline" onClick={() => supabase.auth.signOut()}><LogOut size={15}/> 退出登录</button></div></div>
    <div className="admin-stats"><div><small>全部方案</small><b>{rows.length}</b></div><div><small>待审核</small><b>{counts.pending}</b></div><div><small>已公开</small><b>{counts.approved}</b></div><div><small>已退回</small><b>{counts.rejected}</b></div></div>
    <div className="teacher-columns"><div className="panel teacher-rooms"><div className="panel-title"><div><h2>创建实时实验室</h2><p className="muted">创建后将邀请码发给学生，全班可同步记录操作。</p></div><Radio size={23}/></div>
      <form onSubmit={createRoom}><Field label="实验室名称"><input value={roomTitle} onChange={e => setRoomTitle(e.target.value)} placeholder="例如：高一（2）班水果电池探究" required/></Field><Field label="实验主题"><select value={roomExp} onChange={e => setRoomExp(e.target.value)}>{EXPERIMENTS.map(x => <option key={x.id} value={x.id}>{x.title}</option>)}</select></Field><button className="btn primary full">创建课堂邀请码</button></form>
      <h3 className="subheading">实验室列表</h3>{rooms.length === 0 ? <p className="muted">还没有创建实时实验室。</p> : rooms.map(r => <div className="room-admin-card" key={r.id}><div><b>{r.title}</b><strong>{r.room_code}</strong><small>{EXPERIMENTS.find(e => e.id === r.experiment_id)?.title}</small></div><div><span className={r.is_open ? 'room-status open' : 'room-status closed'}>{r.is_open ? '开放' : '已关闭'}</span><button className="text-button" onClick={() => setViewingRoom(r)}>查看记录</button>{r.is_open && <button className="text-button danger-text" onClick={() => closeRoom(r)}>关闭</button>}</div></div>)}
      {viewingRoom && <div className="teacher-live-view"><div className="feed-header"><div><b>课堂记录：{viewingRoom.title}</b><p className="muted">邀请码 {viewingRoom.room_code} · 实时更新</p></div><button className="text-button" onClick={() => {setViewingRoom(null);setViewingEntries([]);setViewingMeasurements([]);}}>关闭视图</button></div>{viewingEntries.length === 0 ? <p className="muted">暂时没有文字操作记录。</p> : viewingEntries.map(entry => <div className="teacher-entry" key={entry.id}><b>{entry.student_label} · {entry.stage}</b><small>{entry.class_name} · {new Date(entry.created_at).toLocaleString('zh-CN')}</small><p>{entry.observation}</p>{entry.measured_value !== null && <strong>{entry.measured_value} {entry.unit || ''}</strong>}{entry.media?.filter(m => m.signedUrl).map(m => <a className="entry-photo" href={m.signedUrl} target="_blank" rel="noreferrer" key={m.id}><img src={m.signedUrl} alt={m.file_name}/><span>{m.file_name}</span></a>)}</div>)}<DataAnalysisPanel rows={viewingMeasurements} title="教师端：全班真实测量数据与自动图表"/></div>}
    </div><div className="panel teacher-reviews"><div className="panel-title"><div><h2>方案审核</h2><p className="muted">评分与审核意见将写入记录。</p></div><ClipboardList size={23}/></div>
      <div className="filter-tabs">{[['pending','待审核'],['approved','已公开'],['rejected','已退回'],['all','全部']].map(([v,l]) => <button className={filter === v ? 'active' : ''} key={v} onClick={() => setFilter(v)}>{l}</button>)}</div>
      {busy ? <p className="muted">正在加载…</p> : filtered.length === 0 ? <div className="empty-feed"><ClipboardList/><b>当前没有方案</b></div> : <div className="review-list">{filtered.map(r => <article className="review-card" key={r.id}><div className="review-head"><span className={`status ${r.status}`}>{r.status === 'pending' ? '待审核' : r.status === 'approved' ? '已公开' : '已退回'}</span><small>{r.student_name} · {r.class_name}</small></div><h3>{r.title}</h3><p><b>探究目的：</b>{r.objective}</p><details><summary>查看完整方案</summary>{[['原理',r.principle],['材料',r.materials],['变量',r.variables],['步骤',r.procedure],['预期',r.expected],['安全',r.safety],['数据评价',r.data_plan]].map(([k,v]) => v && <p key={k}><b>{k}：</b>{v}</p>)}</details><div className="review-fields"><Field label="审核评分（0—100）"><input type="number" min="0" max="100" value={score[r.id] ?? r.review_score ?? ''} onChange={e => setScore(old => ({ ...old, [r.id]: e.target.value }))}/></Field><Field label="审核意见"><textarea rows="2" value={review[r.id] ?? r.review_feedback ?? ''} onChange={e => setReview(old => ({ ...old, [r.id]: e.target.value }))} placeholder="指出优点、问题和修改建议"/></Field></div><div className="review-actions">{r.status !== 'approved' && <button className="btn approve" onClick={() => changeStatus(r, 'approved')}><CheckCircle2 size={15}/> 通过并公开</button>}{r.status !== 'rejected' && <button className="btn reject" onClick={() => changeStatus(r, 'rejected')}>退回修改</button>}</div></article>)}</div>}
    </div></div>
  </section>;
}

function Home({ setTab }) {
  return <section className="hero-wrap"><div className="hero"><div className="hero-copy"><span className="eyebrow">STEM × GREEN CHEMISTRY</span><h1>让化学实验连接生活，<br/><em>让绿色创新改变世界。</em></h1><p>课前虚拟模拟形成假设，课中真实实验采集证据，课后共享数据并反思优化。把每一次实验探索变成可记录、可讨论、可改进的学习过程。</p><div className="hero-actions"><button className="btn primary" onClick={() => setTab('sim')}>开始虚拟实验 <Play size={16}/></button><button className="btn ghost" onClick={() => setTab('lab')}>进入真实实验室 <Activity size={16}/></button></div><div className="hero-note"><ShieldCheck size={16}/> 虚拟模拟与真实测量分开标注 · 教师审核与课堂邀请码管理</div></div><div className="hero-art"><div className="art-orbit orbit-one"/><div className="art-orbit orbit-two"/><div className="art-leaf">✳</div><div className="art-glass"><FlaskConical size={112} strokeWidth={1.1}/><span/></div><div className="art-tag tag-top">EXPLORE</div><div className="art-tag tag-bottom">RE-GENERATE</div></div></div>
    <div className="stats-strip"><div><b>04</b><span>主题实验</span></div><div><b>02</b><span>学习方式</span></div><div><b>LIVE</b><span>课堂实时记录</span></div><div><b>STEM</b><span>跨学科实践</span></div></div>
    <section className="section"><div className="section-heading"><div><span className="eyebrow">EXPLORE & CREATE</span><h2>四大实验主题</h2><p>从能源探究到资源回收，构建递进式绿色创新实验体系。</p></div></div><div className="experiment-grid">{EXPERIMENTS.map(e => <ExperimentCard key={e.id} experiment={e} onSelect={() => setTab('sim')}/>)}</div></section>
    <section className="callout"><div><span className="eyebrow">SIMULATE · EXPERIMENT · REFLECT</span><h2>先预测，再验证，让数据说话。</h2><p>虚拟模型用于提出假设，线下实验用于获取证据，课堂实时空间用于协作分析。</p></div><button className="btn light" onClick={() => setTab('lab')}>加入课堂实验 <ChevronRight size={16}/></button></section>
  </section>;
}

export default function App() {
  const [tab, setTab] = useState('home');
  const [message, setMessage] = useState('');
  const [session, setSession] = useState(null);
  const [mobileMenu, setMobileMenu] = useState(false);
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, current) => setSession(current));
    return () => listener.subscription.unsubscribe();
  }, []);
  const currentLabel = NAV.find(x => x[0] === tab)?.[1] || '首页';
  return <div className="app-shell">
    <header className="topbar"><a className="brand" href="#" onClick={e => { e.preventDefault(); setTab('home'); }}><span className="brand-mark"><Leaf size={22}/></span><span><b>绿色化学·创想实验室</b><small>STEM GREEN CHEMISTRY LAB</small></span></a><button className="mobile-toggle" onClick={() => setMobileMenu(v => !v)}>☰</button><nav className={mobileMenu ? 'nav open' : 'nav'}>{NAV.map(([id,label,Icon]) => <button key={id} className={tab === id ? 'active' : ''} onClick={() => { setTab(id); setMobileMenu(false); setMessage(''); }}><Icon size={16}/>{label}</button>)}</nav><span className="top-status"><i className={isConfigured ? 'dot live' : 'dot'}/>{isConfigured ? '在线服务已配置' : '演示模式'}</span></header>
    <main>{!isConfigured && <Notice tone="warning">尚未配置 Supabase 环境变量：当前仅可体验虚拟模拟，在线提交、实时课堂与教师登录不可用。</Notice>}{message && <Notice tone="info" onClose={() => setMessage('')}>{message}</Notice>}
      {tab === 'home' && <Home setTab={setTab}/>}
      {tab === 'sim' && <SimulationLab onMessage={setMessage}/>}
      {tab === 'lab' && <RealLab message={message} setMessage={setMessage}/>}
      {tab === 'submit' && <SubmissionForm setMessage={setMessage}/>}
      {tab === 'gallery' && <Gallery setMessage={setMessage}/>}
      {tab === 'teacher' && <TeacherPanel session={session} setMessage={setMessage}/>}
    </main>
    <footer><div className="footer-brand"><Leaf size={18}/> 绿色化学·创想实验室</div><p>STEM导向中学化学绿色创新实验开发与教学实践研究</p><small>虚拟模拟仅用于形成假设；真实实验数据须由学生实际测量并如实记录。</small></footer>
  </div>;
}
