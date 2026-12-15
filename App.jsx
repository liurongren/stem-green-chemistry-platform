import React, { useEffect, useMemo, useState } from "react";
import {
  FlaskConical, Leaf, UploadCloud, BookOpen, ClipboardList, ShieldCheck,
  Users, BarChart3, LogIn, LogOut, Check, X, Clock3, FileText, Download,
  RefreshCw, ChevronRight, AlertTriangle, Menu, XCircle
} from "lucide-react";
import { supabase, isConfigured } from "./supabase";

const experiments = [
  {
    id: "fruit-battery", no: "01", field: "能源", level: "入门探究",
    title: "谁是最强“水果电池”？",
    subtitle: "不同电极与电解质对电压稳定性的探究",
    knowledge: "原电池、氧化还原反应、电极反应与简单电学测量",
    prompt: "比较水果种类、电极材料等因素对水果电池电压及放电稳定性的影响。",
    image: "🍋"
  },
  {
    id: "thermochromic", no: "02", field: "材料", level: "核心探究",
    title: "温致变色材料与温度指示剂",
    subtitle: "温度变化对配位平衡及材料颜色的影响",
    knowledge: "配位化合物、化学平衡及温度对平衡的影响",
    prompt: "探究温度变化与氯化钴-琼脂体系颜色变化之间的关系，并思考材料的应用。",
    image: "🌡️"
  },
  {
    id: "fruit-adsorption", no: "03", field: "环境", level: "进阶探究",
    title: "果皮/天然材料吸附微型塑料",
    subtitle: "天然材料对模拟微塑料的吸附性能探究",
    knowledge: "吸附作用、材料性质、环境治理与数据分析",
    prompt: "比较不同天然材料、用量或处理条件对模拟微塑料去除效果的影响。",
    image: "🍊"
  },
  {
    id: "plastic-reuse", no: "04", field: "回收", level: "综合实践",
    title: "废旧塑料简易改性与环保利用",
    subtitle: "废旧泡沫塑料的改性设计与资源化利用",
    knowledge: "有机高分子材料、聚合物性能、废物回收与工程设计",
    prompt: "围绕废旧泡沫塑料资源化利用，提出材料配方、性能评价及作品设计方案。",
    image: "♻️"
  }
];

const emptyForm = {
  experiment_id: "fruit-battery", student_name: "", class_name: "", title: "",
  objective: "", principle: "", materials: "", variables: "", procedure: "",
  expected: "", safety: "", data_plan: ""
};

function ConfigNotice() {
  return <div className="notice config"><AlertTriangle size={18}/><div><b>平台尚未连接在线数据库</b><p>当前显示的是可预览界面。完成部署说明中的 Supabase 配置后，方案提交、文件上传、教师审核和实时同步才会启用。</p></div></div>;
}

function App() {
  const [tab, setTab] = useState("home");
  const [form, setForm] = useState(emptyForm);
  const [file, setFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [approved, setApproved] = useState([]);
  const [loadingList, setLoadingList] = useState(false);
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [session, setSession] = useState(null);
  const [adminRows, setAdminRows] = useState([]);
  const [adminBusy, setAdminBusy] = useState(false);
  const [filter, setFilter] = useState("all");
  const [mobileMenu, setMobileMenu] = useState(false);

  const selectedExperiment = experiments.find(e => e.id === form.experiment_id) || experiments[0];

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, current) => setSession(current));
    return () => listener.subscription.unsubscribe();
  }, []);

  const loadApproved = async () => {
    if (!supabase) return;
    setLoadingList(true);
    const { data, error } = await supabase.from("submissions")
      .select("id,experiment_id,student_name,class_name,title,objective,principle,materials,variables,procedure,expected,safety,data_plan,created_at")
      .eq("status", "approved").order("created_at", { ascending: false });
    if (!error) setApproved(data || []);
    setLoadingList(false);
  };

  const loadAdminRows = async () => {
    if (!supabase || !session) return;
    setAdminBusy(true);
    const { data, error } = await supabase.from("submissions")
      .select("*").order("created_at", { ascending: false });
    if (!error) setAdminRows(data || []);
    else setMessage("读取管理列表失败：" + error.message);
    setAdminBusy(false);
  };

  useEffect(() => {
    if (!supabase) return;
    loadApproved();
    const channel = supabase.channel("public-submission-updates")
      .on("postgres_changes", { event: "*", schema: "public", table: "submissions" }, () => loadApproved())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  useEffect(() => { if (session) loadAdminRows(); }, [session]);

  const setField = (key, value) => setForm(old => ({ ...old, [key]: value }));

  const submit = async (event) => {
    event.preventDefault();
    setMessage("");
    if (!supabase) return setMessage("请先完成 Supabase 配置，平台才能接收真实提交。");
    if (!form.student_name.trim() || !form.class_name.trim() || !form.title.trim() || !form.objective.trim() || !form.procedure.trim()) {
      return setMessage("请至少填写姓名、班级、方案名称、实验目的和实验步骤。");
    }
    setSubmitting(true);
    const submissionId = crypto.randomUUID();
    const payload = { ...form, id: submissionId, status: "pending" };
    const { error: insertError } = await supabase.from("submissions").insert(payload);
    if (insertError) {
      setSubmitting(false);
      return setMessage("提交失败：" + insertError.message);
    }
    if (file) {
      const safeName = file.name.replace(/[^\w.\-\u4e00-\u9fa5]/g, "_");
      const path = `${submissionId}/${Date.now()}_${safeName}`;
      const { error: uploadError } = await supabase.storage.from("experiment-files").upload(path, file, {
        cacheControl: "3600", upsert: false
      });
      if (uploadError) {
        setSubmitting(false);
        return setMessage("方案已保存，但附件上传失败：" + uploadError.message + "。请在教师端核查或重新提交附件。");
      }
      const { error: attachError } = await supabase.from("submission_files").insert({
        submission_id: submissionId, file_path: path, file_name: file.name, file_size: file.size, mime_type: file.type || "application/octet-stream"
      });
      if (attachError) {
        setSubmitting(false);
        return setMessage("方案已保存，但附件信息登记失败：" + attachError.message);
      }
    }
    setForm(emptyForm);
    setFile(null);
    setSubmitting(false);
    setMessage("提交成功！当前状态为“待教师审核”，审核通过后将向全班公开。");
  };

  const signIn = async (event) => {
    event.preventDefault();
    if (!supabase) return setMessage("请先配置 Supabase。");
    const { error } = await supabase.auth.signInWithPassword({ email: adminEmail, password: adminPassword });
    setMessage(error ? "登录失败：" + error.message : "登录成功。");
  };

  const updateStatus = async (id, status) => {
    if (!supabase) return;
    const { error } = await supabase.from("submissions").update({ status, reviewed_at: new Date().toISOString() }).eq("id", id);
    if (error) setMessage("审核操作失败：" + error.message);
    else { setMessage(status === "approved" ? "已审核通过并公开。" : "已退回修改。"); await loadAdminRows(); await loadApproved(); }
  };

  const downloadAttachment = async (submissionId) => {
    const { data: rows, error } = await supabase.from("submission_files").select("*").eq("submission_id", submissionId);
    if (error || !rows?.length) return setMessage("未找到附件。");
    const { data, error: signedError } = await supabase.storage.from("experiment-files").createSignedUrl(rows[0].file_path, 120);
    if (signedError) return setMessage("附件读取失败：" + signedError.message);
    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  };

  const exportCsv = () => {
    const headers = ["实验项目","姓名","班级","方案名称","实验目的","实验原理","材料器材","变量控制","实验步骤","预期结果","安全注意","数据计划","提交时间","审核状态"];
    const rows = adminRows.map(r => [
      experiments.find(e=>e.id===r.experiment_id)?.title || r.experiment_id,
      r.student_name,r.class_name,r.title,r.objective,r.principle,r.materials,r.variables,r.procedure,r.expected,r.safety,r.data_plan,r.created_at,r.status
    ]);
    const csv = [headers, ...rows].map(row => row.map(v => `"${String(v ?? "").replaceAll('"','""')}"`).join(",")).join("\r\n");
    const blob = new Blob(["\ufeff"+csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob); const a = document.createElement("a");
    a.href=url; a.download="STEM绿色化学实验方案汇总.csv"; a.click(); URL.revokeObjectURL(url);
  };

  const counts = useMemo(() => ({
    approved: adminRows.filter(r=>r.status==="approved").length,
    pending: adminRows.filter(r=>r.status==="pending").length,
    rejected: adminRows.filter(r=>r.status==="rejected").length
  }), [adminRows]);
  const shownAdminRows = filter === "all" ? adminRows : adminRows.filter(r=>r.status===filter);

  const nav = [
    ["home","平台首页",Leaf],["experiments","实验中心",FlaskConical],
    ["submit","提交方案",UploadCloud],["gallery","方案展示",Users],["admin","教师后台",ShieldCheck]
  ];

  return <div className="app-shell">
    <header className="topbar">
      <a className="brand" href="#" onClick={e=>{e.preventDefault();setTab("home")}}>
        <span className="brand-mark"><Leaf size={22}/></span>
        <span><b>绿色化学·创想实验室</b><small>STEM GREEN CHEMISTRY LAB</small></span>
      </a>
      <button className="mobile-toggle" onClick={()=>setMobileMenu(!mobileMenu)}><Menu/></button>
      <nav className={mobileMenu ? "nav open" : "nav"}>
        {nav.map(([id,label,Icon])=><button key={id} className={tab===id?"active":""} onClick={()=>{setTab(id);setMobileMenu(false);setMessage("");}}><Icon size={16}/>{label}</button>)}
      </nav>
      <span className="top-status"><span className={isConfigured?"dot live":"dot"}></span>{isConfigured?"在线服务已配置":"演示预览模式"}</span>
    </header>

    <main>
      {!isConfigured && <ConfigNotice/>}
      {message && <div className="notice message"><span>{message}</span><button onClick={()=>setMessage("")}><X size={16}/></button></div>}

      {tab==="home" && <section className="hero-wrap">
        <div className="hero">
          <div className="hero-copy">
            <span className="eyebrow"><span className="eyebrow-line"></span> STEM × GREEN CHEMISTRY</span>
            <h1>让化学实验连接生活，<br/><em>让绿色创新</em>改变世界。</h1>
            <p>以真实问题为起点，以实验探究为路径。围绕能源、材料、环境与回收四大主题，开启你的绿色化学创新之旅。</p>
            <div className="hero-actions"><button className="btn primary" onClick={()=>setTab("experiments")}>进入实验中心 <ChevronRight size={17}/></button><button className="btn ghost" onClick={()=>setTab("submit")}>提交我的方案 <UploadCloud size={17}/></button></div>
            <div className="hero-note"><ShieldCheck size={16}/> 教师审核后公开 · 每位学生独立提交</div>
          </div>
          <div className="hero-art"><div className="art-orbit orbit-one"></div><div className="art-orbit orbit-two"></div><div className="art-leaf">✳</div><div className="art-glass"><FlaskConical size={112} strokeWidth={1.1}/><span></span></div><div className="art-tag tag-top">LOW-COST</div><div className="art-tag tag-bottom">RE-GENERATE</div></div>
        </div>
        <div className="stats-strip">
          <div><b>04</b><span>主题实验</span></div><div><b>01</b><span>在线提交入口</span></div><div><b>∞</b><span>创意方案可能</span></div><div><b>STEM</b><span>跨学科实践</span></div>
        </div>
        <section className="section">
          <div className="section-heading"><div><span className="eyebrow">EXPLORE & CREATE</span><h2>四大实验主题</h2><p>由基础探究走向综合实践，逐步形成完整的STEM探究能力。</p></div><button className="text-link" onClick={()=>setTab("experiments")}>查看全部实验 <ChevronRight size={16}/></button></div>
          <div className="experiment-grid">{experiments.map(e=><ExperimentCard key={e.id} exp={e} onClick={()=>{setForm({...emptyForm,experiment_id:e.id});setTab("submit")}}/>)}</div>
        </section>
        <section className="callout"><div><span className="eyebrow">FROM IDEA TO EVIDENCE</span><h2>你的实验方案，值得被看见。</h2><p>独立设计、在线提交、教师审核、全班共享。让每一次尝试都成为可交流、可改进的学习成果。</p></div><button className="btn light" onClick={()=>setTab("submit")}>开始提交 <ChevronRight size={17}/></button></section>
      </section>}

      {tab==="experiments" && <section className="page-section">
        <PageTitle eyebrow="EXPERIMENT LIBRARY" title="实验中心" desc="依据项目申报书设置四个梯度递进的绿色创新实验。选择主题，提交你的实验设计。"/>
        <div className="experiment-grid">{experiments.map(e=><ExperimentCard key={e.id} exp={e} onClick={()=>{setForm({...emptyForm,experiment_id:e.id});setTab("submit")}} detailed/>)}</div>
        <div className="notice safety"><AlertTriangle/><div><b>实验安全提示</b><p>本平台用于教学设计交流，不替代教师现场指导和学校实验室安全管理。尤其是含氯化钴体系及塑料溶解/改性实验，须由教师依据实际试剂、浓度、溶剂安全数据表和学校制度审核后实施；不得仅凭平台方案自行开展。</p></div></div>
      </section>}

      {tab==="submit" && <section className="page-section narrow">
        <PageTitle eyebrow="SUBMIT YOUR IDEA" title="提交个人实验方案" desc="每位学生独立填写。提交后先进入教师审核区，审核通过后才会展示给全班。"/>
        <form className="form-card" onSubmit={submit}>
          <div className="form-section-title"><span>01</span><div><b>基本信息</b><small>请填写真实姓名与班级，便于教师整理反馈。</small></div></div>
          <div className="form-grid two">
            <Field label="姓名 *"><input required value={form.student_name} onChange={e=>setField("student_name",e.target.value)} placeholder="请输入姓名"/></Field>
            <Field label="班级 *"><input required value={form.class_name} onChange={e=>setField("class_name",e.target.value)} placeholder="例如：高一（2）班"/></Field>
          </div>
          <Field label="选择实验主题 *"><select value={form.experiment_id} onChange={e=>setField("experiment_id",e.target.value)}>{experiments.map(e=><option value={e.id} key={e.id}>{e.no} · {e.title}</option>)}</select></Field>
          <div className="selected-exp"><span>{selectedExperiment.image}</span><div><b>{selectedExperiment.title}</b><small>{selectedExperiment.prompt}</small></div></div>
          <Field label="方案名称 *"><input required value={form.title} onChange={e=>setField("title",e.target.value)} placeholder="为你的实验方案拟定一个名称"/></Field>
          <div className="form-section-title"><span>02</span><div><b>实验设计</b><small>尽量具体、可操作；不确定的内容可标注“待验证”。</small></div></div>
          <Field label="实验目的与探究问题 *"><textarea required rows="3" value={form.objective} onChange={e=>setField("objective",e.target.value)} placeholder="你想解决什么问题？准备探究什么变量？"/></Field>
          <Field label="实验原理"><textarea rows="3" value={form.principle} onChange={e=>setField("principle",e.target.value)} placeholder="写出涉及的化学原理及跨学科知识。"/></Field>
          <Field label="材料与器材"><textarea rows="3" value={form.materials} onChange={e=>setField("materials",e.target.value)} placeholder="列出材料、器材及拟使用的用量；危险试剂须注明浓度和安全依据。"/></Field>
          <Field label="变量控制与对照设计"><textarea rows="3" value={form.variables} onChange={e=>setField("variables",e.target.value)} placeholder="自变量、因变量、控制变量、对照组如何设置？"/></Field>
          <Field label="实验步骤 *"><textarea required rows="5" value={form.procedure} onChange={e=>setField("procedure",e.target.value)} placeholder="分步骤描述实验流程，并说明如何记录现象和数据。"/></Field>
          <Field label="预期现象与结果"><textarea rows="3" value={form.expected} onChange={e=>setField("expected",e.target.value)} placeholder="预测可能出现的现象，并说明判断依据。"/></Field>
          <Field label="安全措施与废弃物处理"><textarea rows="3" value={form.safety} onChange={e=>setField("safety",e.target.value)} placeholder="个人防护、教师监管、风险点、废液/废料分类处理方式。"/></Field>
          <Field label="数据记录与评价计划"><textarea rows="3" value={form.data_plan} onChange={e=>setField("data_plan",e.target.value)} placeholder="计划记录哪些数据？如何比较实验效果？"/></Field>
          <div className="form-section-title"><span>03</span><div><b>附件上传</b><small>可上传实验方案、设计草图、数据表或照片。</small></div></div>
          <label className="upload-zone"><UploadCloud size={28}/><b>{file ? file.name : "点击选择或拖入文件"}</b><small>支持 PDF、DOC、DOCX、XLS、XLSX、PNG、JPG；单个文件建议不超过 15 MB</small><input type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg" onChange={e=>setFile(e.target.files?.[0]||null)}/>{file && <button type="button" className="remove-file" onClick={e=>{e.preventDefault();setFile(null)}}><XCircle size={15}/> 移除附件</button>}</label>
          <label className="checkline"><input type="checkbox" required/> 我确认提交内容为本人设计，并理解方案需经教师审核后才会公开。</label>
          <button className="btn primary submit-btn" disabled={submitting}>{submitting?"正在提交…":"提交实验方案"} <UploadCloud size={17}/></button>
          <p className="privacy-note"><ShieldCheck size={14}/> 个人信息仅用于课程教学管理；公开展示时建议教师隐藏学生姓名或仅展示班级与方案内容。</p>
        </form>
      </section>}

      {tab==="gallery" && <section className="page-section">
        <PageTitle eyebrow="STUDENT WORKS" title="优秀方案展示" desc="仅展示教师审核通过的方案。新提交内容不会直接公开。"/>
        {!isConfigured ? <div className="empty-state"><Users size={34}/><b>等待平台连接</b><p>完成数据库配置并有方案通过审核后，这里将自动显示全班作品。</p></div> :
          loadingList ? <div className="empty-state"><RefreshCw className="spin"/><p>正在加载方案…</p></div> :
          approved.length===0 ? <div className="empty-state"><ClipboardList size={34}/><b>暂时还没有公开方案</b><p>期待第一份经过教师审核的实验设计。</p></div> :
          <div className="gallery-grid">{approved.map(row=><SubmissionCard key={row.id} row={row}/>)}</div>}
      </section>}

      {tab==="admin" && <section className="page-section">
        <PageTitle eyebrow="TEACHER WORKSPACE" title="教师管理后台" desc="教师登录后可审核学生方案、查看附件、公开优秀作品并导出汇总数据。"/>
        {!session ? <form className="login-card" onSubmit={signIn}><div className="login-icon"><ShieldCheck size={26}/></div><h3>教师身份验证</h3><p>使用已在 Supabase Auth 中创建并加入管理员名单的教师账号登录。</p><Field label="教师邮箱"><input type="email" required value={adminEmail} onChange={e=>setAdminEmail(e.target.value)} placeholder="teacher@example.com"/></Field><Field label="密码"><input type="password" required value={adminPassword} onChange={e=>setAdminPassword(e.target.value)} placeholder="请输入密码"/></Field><button className="btn primary full"><LogIn size={17}/> 登录管理后台</button></form> :
          <div className="admin-area">
            <div className="admin-toolbar"><div><b>已登录：{session.user.email}</b><small>审核操作将实时更新学生端展示。</small></div><div className="toolbar-actions"><button className="btn outline" onClick={loadAdminRows}><RefreshCw size={15}/> 刷新</button><button className="btn outline" onClick={exportCsv}><Download size={15}/> 导出CSV</button><button className="btn outline" onClick={()=>supabase.auth.signOut()}><LogOut size={15}/> 退出</button></div></div>
            <div className="admin-stats"><div><small>全部提交</small><b>{adminRows.length}</b></div><div><small>待审核</small><b>{counts.pending}</b></div><div><small>已公开</small><b>{counts.approved}</b></div><div><small>已退回</small><b>{counts.rejected}</b></div></div>
            <div className="filter-row">{[["all","全部"],["pending","待审核"],["approved","已公开"],["rejected","已退回"]].map(([v,l])=><button key={v} className={filter===v?"selected":""} onClick={()=>setFilter(v)}>{l}</button>)}</div>
            {adminBusy ? <div className="empty-state"><RefreshCw className="spin"/>正在读取…</div> : shownAdminRows.length===0 ? <div className="empty-state"><ClipboardList/><p>当前分类暂无方案。</p></div> :
              <div className="admin-list">{shownAdminRows.map(row=><AdminSubmission key={row.id} row={row} onApprove={()=>updateStatus(row.id,"approved")} onReject={()=>updateStatus(row.id,"rejected")} onDownload={()=>downloadAttachment(row.id)}/>)}</div>}
          </div>}
      </section>}
    </main>
    <footer><div className="footer-brand"><Leaf size={18}/> 绿色化学·创想实验室</div><p>STEM导向中学化学绿色创新实验开发与教学实践研究</p><small>教学资源平台 · 四川师范大学化学与材料科学学院项目成果设计</small></footer>
  </div>;
}

function PageTitle({eyebrow,title,desc}) { return <div className="page-title"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{desc}</p></div>; }
function Field({label,children}) { return <label className="field"><span>{label}</span>{children}</label>; }
function ExperimentCard({exp,onClick,detailed=false}) {
  return <article className="experiment-card" onClick={onClick} role="button" tabIndex="0" onKeyDown={e=>e.key==="Enter"&&onClick()}>
    <div className={`exp-visual ${exp.id}`}><span className="exp-number">{exp.no}</span><span className="exp-emoji">{exp.image}</span><span className="exp-field">{exp.field}</span></div>
    <div className="exp-body"><div className="exp-meta"><span>{exp.level}</span><span>STEM LAB</span></div><h3>{exp.title}</h3><p>{exp.subtitle}</p>{detailed&&<div className="knowledge"><b>关联知识</b><span>{exp.knowledge}</span></div>}<div className="card-link">设计我的方案 <ChevronRight size={16}/></div></div>
  </article>;
}
function SubmissionCard({row}) {
  const exp=experiments.find(e=>e.id===row.experiment_id);
  return <article className="submission-card"><div className="submission-top"><span className="pill">{exp?.field||"实验方案"}</span><small>{new Date(row.created_at).toLocaleDateString("zh-CN")}</small></div><h3>{row.title}</h3><p className="submission-author">{row.class_name} · 学生方案</p><div className="submission-snippet"><b>探究目的</b><p>{row.objective}</p></div>{row.principle&&<div className="submission-snippet"><b>实验原理</b><p>{row.principle}</p></div>}<details><summary>查看完整方案</summary><div className="details-content">{[["材料器材",row.materials],["变量控制",row.variables],["实验步骤",row.procedure],["预期结果",row.expected],["安全措施",row.safety],["数据计划",row.data_plan]].filter(x=>x[1]).map(([k,v])=><p key={k}><b>{k}：</b>{v}</p>)}</div></details></article>;
}
function AdminSubmission({row,onApprove,onReject,onDownload}) {
  const exp=experiments.find(e=>e.id===row.experiment_id);
  return <article className="admin-item"><div className="admin-item-head"><div><span className={`status ${row.status}`}>{row.status==="pending"?"待审核":row.status==="approved"?"已公开":"已退回"}</span><span className="admin-exp">{exp?.title||row.experiment_id}</span></div><small>{new Date(row.created_at).toLocaleString("zh-CN")}</small></div><h3>{row.title}</h3><p className="admin-student">{row.student_name} · {row.class_name}</p><div className="admin-detail"><b>实验目的</b><p>{row.objective}</p><b>实验步骤</b><p>{row.procedure}</p>{row.safety&&<><b>安全措施</b><p>{row.safety}</p></>}</div><div className="admin-actions"><button className="btn outline" onClick={onDownload}><Download size={15}/> 下载附件</button>{row.status!=="approved"&&<button className="btn approve" onClick={onApprove}><Check size={15}/> 审核通过并公开</button>}{row.status!=="rejected"&&<button className="btn reject" onClick={onReject}><X size={15}/> 退回修改</button>}</div></article>;
}

export default App;
