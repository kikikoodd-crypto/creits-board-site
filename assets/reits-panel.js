/* C-REITs. DOM construction only. Workbook strings must never become markup. */
(() => {
  'use strict';
  const readonly = !!window.REITS_READONLY;
  if (window.CodexReitsPublic) return;
  const C = window.ReitsCharts;
  function api(path,body) {
    if (window.ReitsStaticClient) return window.ReitsStaticClient.api(path,body);
    throw Error('未能初始化只读数据');
  }
  const tabs = {catalog:'基础目录',market:'二级量价',indices:'指数与行业','cross-asset':'大类比价',valuation:'估值利差',stress:'压力指数'};
  const label = key => ({'932047':'中证全收益','932006':'中证价格','全市场':'中金全市场'}[key] || key);
  const n = (x,k=2) => Number.isFinite(x) ? x.toLocaleString('zh-CN',{minimumFractionDigits:k,maximumFractionDigits:k}) : '—';
  const pct = x => Number.isFinite(x) ? n(x*100)+'%' : '—';
  const pp = x => Number.isFinite(x) ? n(x)+'%' : '—';
  const bp = x => Number.isFinite(x) ? n(x,1)+' bp' : '—';
  const money = x => Number.isFinite(x) ? n(x/10000,0) : '—';
  const rate = x => Number.isFinite(x) ? +(x*100).toFixed(5) : null;
  const unique = xs => [...new Set(xs.filter(Boolean))];
  const by = (key,rows) => unique(rows.map(r=>r[key]));
  const fmt = x => x == null || x === '' ? '—' : String(x);
  const h = (tag, cls, ...kids) => {
    const node = document.createElement(tag);
    if (cls) node.className=cls;
    node.append(...kids.flat().filter(x=>x!=null && x!==false));
    return node;
  };
  const div = (cls,...kids)=>h('div',cls,...kids);
  const line = (...kids)=>div('rt-line',...kids);
  const sub = text=>h('span','rt-sub',text);
  const tag = text=>h('span','rt-tag',text);
  const title = (...kids)=>h('h3','',...kids);
  const card = (...kids)=>div('rt-card',...kids);
  const hint = (...kids)=>div('rt-hint',...kids);
  const grid = (...kids)=>div('rt-grid',...kids);
  const fold = (name,...kids)=>h('details','rt-fold',h('summary','',name),...kids);
  const field = (name,control)=>h('label','rt-field',sub(name),control);
  const tip = (node,text)=>{node.title=text;return node;};
  const smallDate = d=>d?.slice(5) || '待更新';
  function btn(text,action,cls='') {
    const b=h('button',cls,text);
    b.type='button';
    b.onclick=e=>{e.stopPropagation();Promise.resolve().then(()=>action(e)).catch(error=>notice(error.message));};
    return b;
  }
  function select(name,choices,value,change) {
    const node=h('select');
    node.setAttribute('aria-label',name);
    for (const pair of choices) {
      const [v,t]=Array.isArray(pair)?pair:[pair,pair];
      node.add(new Option(t,v));
    }
    node.value=value ?? '';
    node.onchange=()=>change(node.value);
    return node;
  }
  function input(name,type,value,change) {
    const el=h('input');
    el.type=type;
    el.placeholder=name;
    el.setAttribute('aria-label',name);
    el.value=value ?? '';
    if (change) el.onchange=()=>change(el.value);
    return el;
  }
  function check(name,on,change) {
    const b=input(name,'checkbox');
    b.checked=on;
    b.onchange=()=>change(b.checked,b);
    const label=h('label','rt-check',b,name);
    label.onclick=e=>e.stopPropagation();
    return label;
  }
  function segment(choices,value,change) {
    return div('rt-seg',Object.entries(choices).map(([key,text])=>{
      const b=btn(text,()=>change(key),value===key?'on':'');
      b.setAttribute('aria-pressed',String(key===value));
      return b;
    }));
  }
  function kpis(items) {
    return div('rt-kpis',items.map(([name,value,note])=>div('rt-kpi',sub(name),h('strong','',value),sub(note))));
  }
  function sign(x,text=pct(x)) {
    return h('span',x>0?'rt-up':x<0?'rt-down':'',text);
  }
  function bar(x,text=pct(x),max=.12) {
    if (!Number.isFinite(x)) return '—';
    const mark=div('rt-bar',sign(x,text));
    mark.style.setProperty('--amount', Math.min(100,Math.abs(x)/max*100)+'%');
    mark.style.setProperty('--tone',x>=0?'var(--danger)':'var(--rt-blue)');
    return mark;
  }
  function link(url,text) {
    if (!/^https:\/\//i.test(url || '')) return '—';
    const a=h('a','',text);
    a.href=url;
    a.target='_blank';
    a.rel='noopener noreferrer';
    a.onclick=e=>e.stopPropagation();
    return a;
  }
  function sortRows(rows,key,dir) {
    if (!key) return rows;
    return [...rows].sort((a,b)=>{
      const x=a[key],y=b[key];
      if (x==null || y==null) return Number(x==null)-Number(y==null);
      return dir*(typeof x==='number'?x-y:String(x).localeCompare(String(y),'zh-CN'));
    });
  }
  // Column tuples hold label, underlying field for sorting, and optional renderer.
  function table(cols,rows,action,opts={}) {
    const head=h('tr'),body=h('tbody');
    const box=div('rt-table '+(opts.cls||''),h('table','',h('thead','',head),body));
    let order=opts.order || '',dir=opts.dir || -1;
    function fill() {
      const data=opts.arrange ? opts.arrange(order,dir) : sortRows(rows,order,dir);
      body.replaceChildren();
      if (!data.length) {
        const empty=h('td','rt-empty','暂无匹配数据');
        empty.colSpan=cols.length;
        body.append(h('tr','',empty));
      }
      for (const r of data) {
        const tr=h('tr',r._cls || '');
        if (r.security_id) tr.dataset.security=r.security_id;
        if (action && !r._static) {
          tr.classList.add('rt-hit');
          tr.tabIndex=0;
          tr.onclick=()=>action(r);
          tr.onkeydown=e=>{if(e.target===tr && e.key==='Enter') action(r);};
        }
        for (const [,k,render] of cols) {
          const td=h('td');
          const value=render ? render(r[k],r,td) : fmt(r[k]);
          td.append(value ?? '—');
          if (typeof value==='string' && value.length>13) td.title=value;
          tr.append(td);
        }
        body.append(tr);
      }
    }
    for (const [name,key] of cols) {
      const th=h('th','',name);
      if (key && opts.sort!==false) {
        th.className='rt-sort';
        th.onclick=()=>{
          if (order===key) dir=-dir;
          else {order=key;dir=-1;}
          for (const cell of head.children) cell.removeAttribute('aria-sort');
          th.setAttribute('aria-sort',dir===1?'ascending':'descending');
          fill();
        };
      }
      head.append(th);
    }
    fill();
    return box;
  }

  const panel=h('section','reits-panel');
  panel.id='reits-panel';
  panel.setAttribute('aria-label','REITs 市场面板');
  const top=h('header','rt-head'), nav=h('nav','rt-nav'), tools=line();
  const main=div('rt-scroll'), overlay=div('rt-overlay'), drawer=h('aside','rt-drawer'), note=div('rt-notice');
  overlay.append(drawer);
  overlay.onclick=e=>{if(e.target===overlay) hideDrawer();};
  panel.addEventListener('keydown',e=>{if(e.key==='Escape')hideDrawer();});
  note.setAttribute('role','status');
  top.append(nav,tools);
  panel.append(top,main,overlay,note);
  panel.hidden=overlay.hidden=note.hidden=true;
  const filters={query:'',type:'',sector:'',kind:'',unlock:''};
  const blankFilters=()=>Object.keys(filters).forEach(k=>filters[k]='');
  const screen=()=>location.hash.slice(7);
  let tab=Object.hasOwn(tabs,screen())?screen():'catalog';
  let opened=false,serial=0,drawerId=0,noticeTimer,meta={},payload;
  const query={market:{adj:'geo',group:'sector'},indices:{preset:'1y',mode:'pct'},
    'cross-asset':{basis:'tr',mode:'abs',bench:'932047'},valuation:{range:'1y',rate:'10y'}};
  const defaults=()=>({catalog:'listed',full:false,preset:'overview',sub:'off',custom:['全市场','产权','经营权'],
    x:'vol',window:'60',focus:'产权',compare:[],bands:true,sector:'仓储物流',selected:[],target:null,month:'',project:''});
  let options=defaults();
  const collapsed=new Set();
  let scenario,shock={},scenarioTimer;
  function notice(text) {
    clearTimeout(noticeTimer);
    note.textContent=text;
    note.hidden=!text;
    noticeTimer=setTimeout(()=>{note.hidden=true;},5500);
  }
  function hideDrawer() {
    drawerId++;
    C.dispose(drawer);
    overlay.hidden=true;
    drawer.replaceChildren();
  }
  function slide(name,...content) {
    C.dispose(drawer);
    overlay.hidden=false;
    drawer.replaceChildren(div('rt-drawerhead',title(name),btn('关闭',hideDrawer)),...content);
    drawer.scrollTop=0;
  }
  function toolbar() {
    const dates='盘后 '+smallDate(meta.market_date)+' · 周报 '+smallDate(meta.cutoff);
    if (readonly) return tools.replaceChildren(tag(dates));
  }
  async function status() {
    const value=await api('status');
    if (!opened) return;
    meta=value;
    toolbar();
  }
  function navigate(key) {
    if (!Object.hasOwn(tabs,key)) return;
    hideDrawer();
    tab=key;
    history.replaceState(history.state,'',location.pathname+location.search+'#reits-'+tab);
    nav.replaceChildren(...Object.entries(tabs).map(([id,text])=>{
      const b=btn(text,()=>navigate(id),id===tab?'on':'');
      b.dataset.tab=id;
      b.setAttribute('aria-pressed',String(id===tab));
      return b;
    }));
    nav.querySelector('.on')?.scrollIntoView({block:'nearest',inline:'nearest'});
    main.scrollTop=0;
    return load();
  }
  function redraw(keep=true) {
    const scroll=keep?main.scrollTop:0;
    C.dispose(main);
    main.replaceChildren();
    ({catalog,market,indices,'cross-asset':cross,valuation,stress})[tab](payload);
    main.scrollTop=scroll;
  }
  function setQuery(key,value) {
    query[tab][key]=value;
    return load();
  }
  function choose(key,value) {
    options[key]=value;
    redraw();
  }
  function setOpt(key,choices) {
    return segment(choices,options[key],v=>choose(key,v));
  }
  function setRemote(key,choices) {
    return segment(choices,query[tab][key],v=>setQuery(key,v));
  }
  async function load() {
    const id=++serial;
    panel.setAttribute('aria-busy','true');
    try {
      const data=await api(tab+'?'+new URLSearchParams(query[tab]));
      if (!opened || id!==serial) return;
      payload=data;
      if (tab==='stress' && data.overrides) scenario=structuredClone(data.overrides);
      redraw();
    } catch (err) {
      if (serial!==id) return;
      C.dispose(main);
      main.replaceChildren(card(title('暂时无法显示此页'),hint(err.message),btn('重试',load)));
      if (!(err instanceof Error && err.status)) console.error(err);
    } finally {
      if (serial===id) panel.setAttribute('aria-busy','false');
    }
  }
  function countdown(days) {
    return days==null?'—':h('b',days<=30?'rt-up':days<=90?'rt-warn':'',days+' 天');
  }
  function nameCell(value,r) {
    if (r._group) return div('rt-name',h('b','',value),sub(r.count+' 只'));
    const name=div('rt-name',h('b','',value),sub(r.security_id));
    if(r.stale) name.prepend(tip(tag('旧'),'行情截止 '+r.date));
    if (r.div) name.prepend(tip(tag('息'),'分红 '+n(r.div,5)+' 元 · 原始涨跌 '+pct(r.ret_raw)));
    if (r.next_unlock_days!=null && r.next_unlock_days<=30) name.prepend(tag('解'));
    return tip(name,value+' · '+r.security_id);
  }
  function search(placeholder,value,update) {
    const s=input(placeholder,'search',value);
    s.oninput=()=>update(s.value.trim());
    return s;
  }
  function pipeline(data) {
    const key=options.catalog, rows=data.pipeline[key] || [];
    let q='',stage='',sector='';
    const result=div('');
    const update=()=>{
      const filtered=rows.filter(r=>(!stage||r.stage===stage)&&(!sector||r.sector===sector)&&
          [r.name,r.originator,r.manager,r.assets,r.parent].join(' ').toLowerCase().includes(q.toLowerCase()));
      const cols=key==='abs'?[['产品名称','name'],['交易所','exchange'],['编号','id'],['管理人','manager'],['品种','type'],
        ['规模 / 亿','amount',v=>n(v)],['状态','stage'],['更新日','updated'],['受理日','accepted']]:
        [['项目名称','name'],['阶段','stage'],['业态','sector'],['规模 / 亿','amount',v=>n(v)],['原始权益人','originator'],
         ['具体资产','assets'],['进展','detail'],['更新日','updated'],...(key==='live'?
         [['属性','property_class'],['受理','accepted'],['问询','asked'],['回复','replied'],['注册','reg_date'],['询价','inquiry'],
          ['发售','sale'],['上市公告','listing'],['终止','terminated']]:[['控股股东','parent'],['管理人','manager']])];
      const sum=list=>n(list.reduce((s,r)=>s+(r.amount||0),0));
      const items=[['项目数',filtered.length+' 单','截至 '+fmt(data.pipeline.cutoff)],['已披露规模',sum(filtered)+' 亿','未披露金额不计入']];
      if (key==='live') {
        const commercial=filtered.filter(r=>r.sector==='商业不动产');
        items.push(['商业不动产',sum(commercial)+' 亿',commercial.length+' 单'],['已注册未询价',sum(filtered.filter(r=>r.stage==='已注册未询价'))+' 亿','含扩募']);
      }
      result.replaceChildren(kpis(items),table(cols,filtered,r=>slide(r.name,kv(cols.map(([label,k])=>[label,r[k]]))),{cls:'rt-project'}));
    };
    main.append(line(search('搜索项目、资产或机构','',v=>{q=v;update();}),
      select('项目阶段',[['','全部阶段'],...by('stage',rows)],'',v=>{stage=v;update();}),
      key!=='abs'&&select('储备业态',[['','全部业态'],...by('sector',rows)],'',v=>{sector=v;update();})),result);
    update();
  }
  function catalog(data) {
    main.append(line(setOpt('catalog',{listed:'已上市项目 '+data.listed.length,live:'挂网审核项目',reserve:'未上市储备',abs:'持有型不动产ABS'})));
    if (options.catalog!=='listed') return pipeline(data);
    const result=div(''),items=data.listed;
    const update=()=>{
      const rows=items.filter(x=>[x.security_id,x.name,x.originator,...x.core_cities].join(' ').toLowerCase().includes(filters.query.toLowerCase()) &&
        (!filters.type || x.property_class===filters.type) && (!filters.sector || x.sector===filters.sector) &&
        (!filters.kind || (filters.kind==='commercial'?x.is_commercial_reit:x.expansions.length)) &&
        (!filters.unlock || (x.next_unlock_days!=null && x.next_unlock_days<=+filters.unlock)));
      const unlock=rows.filter(x=>x.next_unlock_days!=null && x.next_unlock_days<=90);
      const sum=k=>n(rows.reduce((s,r)=>s+(r[k]||0),0));
      const cols=[['基金 / 代码','name',nameCell],['业态','sector',(v,x)=>div('rt-name',v,sub(x.property_class+(x.is_commercial_reit?' · 商业':'')))],
        ['禁售占比','locked_pct',(v,r)=>tip(bar(v,pp(v)+(r.check_unlock?' *':''),100),'公告推算 '+pp(r.scheduled_locked_pct)+' · DM 非流通 '+pp(r.dm_locked_pct))],
        ['距解禁','next_unlock_days',countdown],['流通盘冲击','next_unlock_float_impact_pct',pp],['下次解禁','next_unlock_date'],
        ['首发价','issue_price',v=>n(v,3)],['首发 / 亿','issue_amount_yi',v=>n(v)],['总份额 / 亿','current_total_shares_yi',v=>n(v,3)],
        ['扩募','expansions',v=>v.length?tag('已扩募'):'—'],['战配','alloc_strategic_pct',pp],['上市日期','listed_date'],
        ['项目数','asset_count'],['核心城市','core_cities',v=>v.join('、')],['剩余年限','remaining_tenor_years',v=>n(v)],
        ['折现率','initial_discount_rate_num',(v,x)=>tip(h('span','',pp(v)),fmt(x.initial_discount_rate_text))],
        ['做市 / 主','mm_total_count',(v,x)=>fmt(v)+' / '+fmt(x.mm_primary_count)],['原始权益人','originator']];
      result.replaceChildren(kpis([['已上市',rows.length+' 只',by('sector',rows).length+' 个业态'],
        ['总市值',sum('mv')+' 亿','流通 '+sum('float_mv')+' 亿'],['90 天内解禁',unlock.length+' 只','30 天内 '+unlock.filter(x=>x.next_unlock_days<=30).length+' 只'],
        ['商业不动产',rows.filter(x=>x.is_commercial_reit).length+' 只','已扩募 '+rows.filter(x=>x.expansions.length).length+' 只']]),
        line(sub('按列名排序 · 选择基金查看档案 · * 场外口径待核'),btn('查看筛选后的量价',()=>{
          options.ids=rows.map(x=>x.security_id);options.group='';navigate('market');
        })),table(cols,rows,r=>profile(r.security_id),{cls:'rt-fixed',order:'next_unlock_days',dir:1}));
    };
    const picker=(key,name,vals)=>select(name,[['',name],...vals],filters[key],v=>{filters[key]=v;update();});
    main.append(line(search('代码、名称、权益人或城市',filters.query,q=>{filters.query=q;update();}),
      picker('type','全部属性',['产权','经营权']),picker('sector','全部业态',by('sector',items)),
      picker('kind','全部项目',[['commercial','商业不动产'],['expansion','已扩募']]),
      picker('unlock','解禁窗口',[['30','30 天内'],['90','90 天内']]),btn('清空',()=>{blankFilters();redraw();})),result,
      fold('中金周度点评与政策新闻',data.commentary.map(t=>hint(t))));
    update();
  }

  function market(d) {
    const p=d.pulse, all=d.summary['全市场'];
    const sectors=by('sector',d.rows);
    const ranked=[...sectors].sort((a,b)=>d.summary[b].daily-d.summary[a].daily);
    const pulse=p['全市场'];
    main.append(kpis([
      [d.date>meta.cutoff?'中金全市场 · 递推':'中金全市场 · 周报',n(pulse?.close),sign(pulse?.daily)],
      ['中证全收益 / 价格',n(p['932047']?.close)+' / '+n(p['932006']?.close),pct(p['932047']?.daily)+' / '+pct(p['932006']?.daily)],
      ['市场成交额',all.amount?n(all.amount/1e8)+' 亿':'—','20 日量比 '+n(all.ratio)+'×'],
      ['涨 / 平 / 跌',[p.up,p.flat,p.down].join(' / '),'20 日新低 '+p.low20+' · 年内新低 '+p.low_year]
    ]),line(sub('领涨 '+fmt(ranked[0])+' · 领跌 '+fmt(ranked.at(-1))),sub('中证统一显示周报基点 · 成交额单位万元')),
    line(setRemote('group',{sector:'行业分组',flat:'全市场排行'}),setRemote('adj',{geo:'等比后复权',add:'现金加回'}),
      btn(options.full?'收起全年':'展开全年',()=>choose('full',!options.full)),
      select('查看成分',[['','全部业态'],'产权','经营权',...sectors],options.group||'',v=>choose('group',v)),
      options.ids&&btn('清除目录筛选',()=>choose('ids',null))));
    const rows=d.rows.filter(r=>(!options.group||[r.sector,r.property_class].includes(options.group))&&
      (!options.ids || options.ids.includes(r.security_id)));
    const month=+d.date.slice(5,7);
    const cols=[['名称 / 代码','name',nameCell],['业态','sector'],['收盘','close',(v,r)=>tip(h('span','',n(v,3)),r.date||'')],
      ['后复权','adj',(v,r)=>tip(h('span','',n(v,3)),'等比 '+n(r.adj_geo,4)+' · 现金 '+n(r.adj_add,4))],
      ...['daily','wtd','mtd','qtd','ytd','since'].map((key,i)=>[['当日','本周','本月','本季','今年','发行以来'][i],key,(v,r,td)=>{
        if (r.div) td.title='原始涨跌 '+pct(r.ret_raw)+' · 每份分红 '+n(r.div,5);
        return bar(v,pct(v),[.015,.04,.07,.12,.3,.4][i]);
      }]),
      ['成交额','amount',money],['周均额','amount_week',money],['月均额','amount_month',money],
      ['量比','ratio',v=>n(v)],['换手','turnover',pp],['周均换手','turnover_week',pp],['月均换手','turnover_month',pp],
      ['发行价','issue_price',v=>n(v,3)],['累计分红率','cum_div_rate',(v,r,td)=>{
        td.title=n(r.cum_div,5)+' 元 / '+fmt(r.div_count)+' 次';return bar(v,pct(v),.5);
      }],...Array.from({length:options.full?12:Math.min(month,6)},(_,i)=>{
        const m=(options.full?12:month)-i;
        return [m+' 月','m'+m,v=>bar(v)];
      })];
    const group=name=>({...d.summary[name],name:(sectors.includes(name)?(collapsed.has(name)?'▸ ':'▾ '):'')+name,
      _group:name,_cls:'rt-aggregate',_static:!sectors.includes(name)});
    function arrange(key,dir) {
      const result=['全市场','产权','经营权'].map(group);
      const ordered=sortRows(rows,key,dir);
      if (d.group==='flat') return result.concat(ordered);
      for (const name of sectors) {
        const members=ordered.filter(x=>x.sector===name);
        if (!members.length) continue;
        result.push(group(name));
        if (!collapsed.has(name)) result.push(...members);
      }
      return result;
    }
    main.append(hint(rows.length+' 只 · 汇总始终覆盖整个板块。'+(d.adj==='geo'?'区间收益含分红再投资，汇总按中金指数。':'区间收益仅加回区间内每份现金分红，与中金个券周报同口径。')),
      table(cols,rows,r=>{
        if (r._group) {
          if (collapsed.has(r._group)) collapsed.delete(r._group); else collapsed.add(r._group);
          redraw();
        } else profile(r.security_id,'price');
      },{cls:'rt-fixed',arrange,order:'daily'}));
  }

  function indices(d) {
    const q=query.indices;
    const all=Object.keys(d.lines), day=d.dates[0],last=d.dates.at(-1);
    const franchise=['市政环保','交通基础设施','能源基础设施'];
    const sectors=all.filter(k=>!['932047','932006','全市场','产权','经营权'].includes(k));
    const property=sectors.filter(k=>!franchise.includes(k));
    const start=input('区间开始','date',day),end=input('区间结束','date',last);
    const views={overview:['932047','932006','全市场','产权','经营权'],property:['全市场',...property],
      franchise:['全市场',...franchise],custom:options.custom};
    const selected=views[options.preset];
    const chooseSeries=key=>{
      if (!selected.includes(key)) {
        options.custom=[key,...selected.slice(0,9)];
        options.preset='custom';
        redraw();
      }
      C.highlight(main.querySelector('.rt-plot'),label(key));
      main.scrollTo({top:0,behavior:'smooth'});
    };
    main.append(line(segment({all:'全周期','3y':'近3年','1y':'近1年',ytd:'YTD',qtd:'QTD',mtd:'MTD',wtd:'WTD','20d':'近20日'},q.preset,v=>{
      query.indices={mode:q.mode,preset:v};load();
    }),start,end,btn('应用',()=>{
      if (!start.value||!end.value||start.value>end.value) return notice('请选择有效区间');
      query.indices={start:start.value,end:end.value,mode:q.mode};load();
    }),setRemote('mode',{pct:'区间涨跌幅',raw:'原始基点'})),
    line(setOpt('preset',{overview:'总览对照',property:'产权 8 行业',franchise:'经营权 3 行业',custom:'自定义组合'}),
      setOpt('sub',{off:'收起副图',amount:'成交额',sentiment:'市场情绪'})));
    if (options.preset==='custom') main.append(line(all.map(k=>check(label(k),selected.includes(k),(v,b)=>{
      if (v&&selected.length>=10 || !v&&selected.length===1) {b.checked=!v;return notice('可比较 1 至 10 条序列');}
      choose('custom',v?[...selected,k]:selected.filter(x=>x!==k));
    }))));
    const late=d.stats.filter(s=>selected.includes(s.name)&&s.start>day).map(s=>s.name+' 自 '+s.start);
    const mainChart=C.chart(d.dates,()=>selected.map(k=>C.line(label(k),d.lines[k],{
      lineStyle:{width:k==='全市场'?2.7:1.7,type:k==='全市场'&&options.preset!=='overview'?'dashed':'solid'}})),
      {height:365,y:d.mode==='raw'?'基点':'%',markers:[[d.cutoff,'周报校准']],group:'rt-index',click:e=>{
        const k=selected.find(x=>label(x)===e.seriesName);
        if (k) chooseSeries(k);
      }});
    const plots=card(mainChart,hint(day+' 至 '+last+' · '+d.cutoff+' 之后为盘后递推，中证按周报基点续接。'+late.join(' · ')));
    if (options.sub!=='off') plots.append(C.chart(d.dates,()=>options.sub==='amount'?
      [{type:'bar',name:'全市场成交额',data:d.amount},C.line('20 日均额',d.ma20)]:[C.line('中金情绪',d.sentiment)],
      {height:210,y:options.sub==='amount'?'亿元':'情绪',group:'rt-index'}));
    const ranking=C.mount(p=>({legend:{show:false},grid:{left:8,right:12,top:12,bottom:12,containLabel:true},
      xAxis:C.axis(p,'%',{scale:false}),yAxis:{...C.category(p,d.stats.map(x=>label(x.name))),inverse:true,boundaryGap:true},
      series:[{name:'区间收益 %',type:'bar',data:d.stats.map(r=>({value:rate(r.total),itemStyle:{color:r.total>0?p.up:p.down}}))}]}),445,
      e=>chooseSeries(d.stats[e.dataIndex].name));
    const cols=[['指数','name',label],['区间涨跌','total',v=>sign(v)],['超额','excess',(v,x,td)=>{
      td.title=fmt(x.excess_start)+' 至 '+fmt(x.excess_end);return sign(v);
    }],['夏普','sharpe',v=>n(v)],['最大回撤','max_dd',pct],['距高点','drawdown',pct],['年化波动','vol',pct],
      ['均额 / 亿','avg_amount',v=>n(v)],['日均换手','avg_turnover',pct],['成分数','count'],['起算日','start'],['截止日','end'],
      ['最高日','high_date'],['最低日','low_date'],['成分',null,(_,x)=>sectors.includes(x.name)?
        btn('查看成分券',()=>{options.ids=null;options.group=x.name;navigate('market');}):'—']];
    main.append(plots,card(title('区间表现排行'),hint('夏普采用同期 10 年国债平均收益率 · 超额按与中证全收益重叠日期计算 · 点击行高亮'),
      div('rt-ranks',ranking,table(cols,d.stats,r=>chooseSeries(r.name)))));
  }
  function cross(d) {
    const year=+d.date.slice(0,4), q=query[tab];
    main.append(line(select('比价年份',[[String(year),year+' YTD'],...Array.from({length:year-2022},(_,i)=>String(year-i-1)),['multi','跨年总览']],
      d.year,v=>setQuery('year',v)),setRemote('mode',{abs:'绝对涨跌',excess:'相对 REITs 超额'}),
      q.mode==='excess'&&setRemote('bench',{'932047':'中证全收益',cicc_all:'中金全市场'}),setRemote('basis',{tr:'全收益对齐',price:'价格指数'})),
      hint('红涨蓝跌 · 价格模式切换中证 REITs、红利及沪深 300。中金行业为总回报，ETF 为后复权。缺数据留空，超额仅比较共同区间。'));
    const late=d.rows.filter(r=>r.end&&r.end<d.date&&(!d.year||d.year==='multi'||d.year===String(year)));
    if (late.length) main.append(hint('最新收盘尚未齐全 · '+late.map(r=>r.name+' 至 '+r.end).join(' · ')));
    const cols=[['资产','name'],...d.labels.map((t,i)=>[t,'v'+i,(v,r,td)=>{
      if (v==null) return '';
      td.style.backgroundColor='color-mix(in srgb, var('+(v>0?'--rt-heat-up':'--rt-blue')+') '+Math.min(86,9+Math.abs(v)*(i===0||d.year==='multi'?260:930))+'%,var(--page))';
      td.title=r.name+' · '+t+' · '+pct(v);
      return n(v*100,1)+'%';
    }]),['静态收益',null,(_,r)=>btn(r.anchor==null?'比价 ↗':pct(r.anchor)+' ↗',()=>{
      options.focus=['中证红利','中证红利全收益'].includes(r.name)?'产权对红利':d.rows.slice(1,15).some(x=>x.name===r.name)&&r.name!=='全市场'?r.name:'产权';
      options.compare=[];navigate('valuation');
    },'rt-link')],['截止日','end']];
    const rows=[];
    for (const [i,t] of ['C-REITs','固收与替代资产','权益宽基','行业映射 ETF'].entries()) {
      rows.push({_cls:'rt-aggregate',name:t});
      for (const r of d.rows.filter(x=>x.level===i)) rows.push({...r,...Object.fromEntries(r.values.map((x,j)=>['v'+j,x]))});
    }
    const heat=table(cols,rows,null,{cls:'rt-heat',sort:false});
    for (const tr of heat.querySelectorAll('.rt-aggregate')) {
      tr.firstChild.colSpan=cols.length;
      tr.replaceChildren(tr.firstChild);
    }
    const dots=d.rows.filter(r=>Number.isFinite(r.annual)&&Number.isFinite(r[options.x])).map(r=>({
      name:r.name,group:r.level,value:[Math.abs(rate(r[options.x])),rate(r.annual),10]}));
    const corr=d.correlation[options.window];
    const dates=unique(Object.values(corr).flat().map(v=>v[0])).sort();
    main.append(heat,grid(card(line(title('风险与年化收益'),setOpt('x',{vol:'年化波动',max_dd:'最大回撤'})),
      C.scatter(dots,options.x==='vol'?'波动率 %':'回撤幅度 %','年化 %')),
      card(line(title('中证 REITs 全收益相关性'),setOpt('window',{'60':'60 日','120':'120 日'})),
        C.chart(dates,()=>Object.entries(corr).map(([name,series])=>{
          const values=new Map(series);
          return C.line(name,dates.map(t=>values.get(t)??null));
        }),{height:310}))));
  }

  function valuation(d) {
    const keys=by('name',d.matrix);
    if (!keys.includes(options.focus)) options.focus='产权';
    const current=d.matrix.find(x=>x.name===options.focus);
    const tracks=unique([current.name,...options.compare]).filter(k=>keys.includes(k));
    const history=d.history[current.name]||[];
    const dates=unique(tracks.flatMap(k=>(d.history[k]||[]).map(v=>v[0]))).sort();
    const bands=['均值','−1σ','+1σ','20%','80%'];
    const reference=d.rate.toUpperCase()+' 国债';
    const focus=k=>{options.compare=[];choose('focus',k);};
    const rank=v=>v==null?'—':h('b',v>=.65?'rt-down':v<.35?'rt-up':'',pct(v));
    main.append(line(setRemote('rate',{'10y':'10Y 国债','30y':'30Y 国债'}),sub('估值日 '+d.date+' · 中金周报校准至 '+d.cutoff)),
      kpis([[reference,pct(d.base),d.anchor_date],['周变动',bp(d.week_change),'年内 '+bp(d.year_change)],
        ['中证红利股息率',pct(d.dy),fmt(d.dy_date)+(d.dy_date>d.cutoff?' 估算':'')],['产权对红利',bp(d.matrix.find(x=>x.name==='产权对红利')?.bps),'股息率按红利价格指数递推']]),
      hint('产权看 TTM 分派率，经营权看中债 IRR。蓝色高分位代表利差偏宽，红色低分位代表利差偏窄。* 为周内估算。'),
      table([['对象','name',(v,r)=>v+(r.estimated?' *':'')],['分派率 / IRR','yield_value',pct],['基准','base',pct],
        ['利差','bps',bp],['周变化','weekly',v=>sign(v,bp(v))],['全历史','all_history_pct',rank],['2024 至今','since_2024_pct',rank],
        ['分位解读','label'],['P/NAV','pnav',v=>n(v)],['TTM','ttm',pct],['日期','date']],
        d.matrix.map(r=>({...r,_cls:r.name===current.name?'rt-active':''})),r=>focus(r.name),{cls:'rt-matrix'}));
    const lines=p=>{
      const multiple=tracks.length>1;
      const series=[];
      function split(key,rows,field,color,yAxisIndex) {
        const values=new Map(rows.map(row=>[row[0],field===3?row[field]:rate(row[field])]));
        const vals=dates.map(day=>values.get(day)??null);
        const cutoff=dates.findIndex(day=>day>d.cutoff);
        const parts=cutoff<0?[vals]:[vals.map((v,i)=>i<cutoff?v:null),vals.map((v,i)=>i>=cutoff-1?v:null)];
        parts.forEach((points,i)=>series.push(C.line(key,points,{yAxisIndex,itemStyle:{color},
          lineStyle:{color,width:2,type:i?'dashed':'solid'}})));
      }
      tracks.forEach((key,i)=>split(key,d.history[key]||[],3,p.colors[i],multiple?0:1));
      if (!multiple) {
        if (options.bands && current.bands?.length) series[0].markLine={silent:true,symbol:'none',
          label:{formatter:'{b}',position:'insideEndTop',color:p.muted},lineStyle:{color:p.muted,type:'dotted'},
          data:current.bands.map((v,i)=>({name:bands[i],yAxis:v})).filter(r=>Number.isFinite(r.yAxis))};
        split(current.estimated&&current.name!=='产权对红利'?'IRR 估算':'分派率或 IRR',history,1,p.colors[1],0);
        split(current.name==='产权对红利'?'红利股息率':reference,history,2,p.colors[2],0);
      }
      return series;
    };
    main.append(card(line(title('历史利差'),select('估值对象',keys,current.name,focus),
        setRemote('range',{all:'全周期','2024':'2024 至今','1y':'近1年',ytd:'YTD'}),
        tracks.length===1?check('统计带',options.bands,v=>choose('bands',v)):btn('单板块精看',()=>choose('compare',[]))),
      line(sub('同框比较'),keys.filter(k=>k!==current.name).map(k=>check(k,tracks.includes(k),(on,b)=>{
        if (on&&tracks.length>=4) {b.checked=false;return notice('最多对比四条利差');}
        choose('compare',on?[...options.compare,k]:options.compare.filter(x=>x!==k));
      }))),
      C.chart(dates,lines,{height:350,y:tracks.length>1?'bp':'%',y2:tracks.length>1?null:'bp',markers:[[d.cutoff,'周报']]}),
      hint('虚线为周报后递推段。产权沿用最新可分配金额，经营权 IRR 采用修正久期估算，下一期校准。')));
    const sectors=by('sector',d.rows);
    if (!sectors.includes(options.sector)) options.sector=sectors[0];
    const peers=d.rows.filter(r=>r.sector===options.sector);
    const rights=peers[0]?.property_class==='经营权';
    const dots=peers.map(r=>({name:r.name,code:r.security_id,value:[
      rights?r.remaining_tenor_years:r.pnav,rate(rights?r.irr:r.ttm),r.float_mv]}))
      .filter(r=>Number.isFinite(r.value[0])&&Number.isFinite(r.value[1]));
    const compare=card(),list=div('');
    const update=()=>compareCash(d,compare);
    update();
    const fill=()=>{
      const picked=options.selected;
      const rows=d.rows.filter(r=>(!options.limit||r.sector===options.sector)&&
        (r.name+r.security_id).toLowerCase().includes((options.search||'').toLowerCase()));
      list.replaceChildren(table([['基金','name',nameCell],['比价',null,(_,r)=>check('',picked.includes(r.security_id),(on,b)=>{
        const first=d.rows.find(x=>picked.includes(x.security_id));
        if (on&&(picked.length>=5 || (first && first.sector!==r.sector))) {
          b.checked=false;return notice('请勾选同一业态的 2–5 只券');
        }
        if (on) picked.push(r.security_id); else picked.splice(picked.indexOf(r.security_id),1);
        update();
      })],['业态','sector'],['TTM','ttm',pct],['管理人预期','expected',pct],['年内年化','annualized',pct],
        ['年化 − 预期','deviation',v=>bar(v,bp(v),100)],['P/NAV','pnav',v=>n(v)],['中债 IRR','irr',(v,r)=>tip(h('span','',pct(v)+(r.estimated?' *':'')),fmt(r.irr_source))],
        ['TTM − IRR','principal',bp],['剩余年限','remaining_tenor_years',v=>n(v)],['收盘','close',v=>n(v,3)],
        ['市值 / 亿','mv',v=>n(v)],['20 日均额 / 万','amount_20',money],['20 日换手','turnover_20',pp],
        ['距解禁','next_unlock_days',countdown]],rows,r=>profile(r.security_id)));
    };
    fill();
    main.append(card(line(title('同业估值'),select('散点业态',sectors,options.sector,v=>choose('sector',v)),sub('点面积随流通市值变化 · 点击查看档案')),
      C.scatter(dots,rights?'剩余年限':'P/NAV',rights?'IRR %':'TTM %',e=>profile(e.data.code))),
      line(title('个券分派率与偏差'),search('搜索名称或代码',options.search,q=>{options.search=q;fill();}),
        check('只看'+options.sector,!!options.limit,v=>{options.limit=v;fill();}),
        btn('清空比价',()=>{options.selected=[];shock={};fill();update();})),compare,list);
  }
  function compareCash(d,box) {
    const rows=options.selected.map(code=>d.rows.find(r=>r.security_id===code)).filter(Boolean);
    box.replaceChildren(title('同业现金流压测 · '+rows.length+' / 5'));
    if (rows.length<2) return box.append(hint('在下表勾选 2–5 只同业券，按可供分配金额和目标利差估算价格。'));
    const reference=rows[0].expected??rows[0].ttm;
    const initial=Number.isFinite(reference)&&Number.isFinite(d.base)?Math.round((reference-d.base)*1e4):null;
    const target=input('目标利差','number',options.target??initial);
    const results=div('');
    const baseline=r=>(r.expected_numerator??r.distributable_numerator);
    const recalc=()=>{
      const spread=target.valueAsNumber;
      const goal=Number.isFinite(d.base)?d.base+spread/1e4:null;
      const values=rows.map(r=>r.mv>0&&Number.isFinite(shock[r.security_id])?shock[r.security_id]/1e4/r.mv:null);
      const metrics=[['现价',r=>n(r.close,3)],['压测后分派率',(_,i)=>pct(values[i])],
        ['对国债利差',(_,i)=>bp(values[i]!=null&&d.base!=null?(values[i]-d.base)*1e4:null)],
        ['相对首券',(_,i)=>bp(values[i]!=null&&values[0]!=null?(values[i]-values[0])*1e4:null)],
        ['目标价', (r,i)=>n(goal>0&&values[i]!=null&&r.close?r.close*values[i]/goal:null,3)],
        ['总市值 / 亿',r=>n(r.mv)],['流通市值 / 亿',r=>n(r.float_mv)],
        ['管理人预期',r=>pct(r.expected)],['年内年化',r=>pct(r.annualized)],['TTM',r=>pct(r.ttm)],
        ['P/NAV',r=>n(r.pnav)],['中债 IRR',r=>pct(r.irr)+(r.estimated?' *':'')],
        ['剩余年限',r=>n(r.remaining_tenor_years)],['20 日均额 / 万',r=>money(r.amount_20)],
        ['20 日均换手',r=>pp(r.turnover_20)],['距解禁',r=>r.next_unlock_days==null?'—':r.next_unlock_days+' 天']];
      for (const [i,ref] of rows.entries()) {
        if (i===0) continue;
        metrics.push(['相对 '+ref.security_id,(_,j)=>bp(values[i]!=null&&values[j]!=null?(values[j]-values[i])*1e4:null)]);
      }
      const body=metrics.map(([name,calc])=>Object.fromEntries([['metric',name],...rows.map((r,i)=>[r.security_id,calc(r,i)])]));
      results.replaceChildren(table([['指标','metric'],...rows.map(r=>[r.name,r.security_id])],body,null,{sort:false}));
    };
    const controls=rows.map(r=>{
      const code=r.security_id,base=baseline(r);
      if (shock[code]==null&&base!=null) shock[code]=+(base*1e4).toFixed(2);
      const amount=input(r.name+'可供分配金额','number',shock[code]);
      amount.min=0;amount.step='any';
      amount.oninput=()=>{shock[code]=amount.valueAsNumber>=0?amount.valueAsNumber:null;recalc();};
      return div('rt-cash',h('b','',r.name),field((r.expected_numerator==null?'TTM 回退':'管理人预期')+' / 万元',amount),
        line([0,5,10,15].map(v=>btn(v?'-'+v+'%':'还原',()=>{
          if (base==null) return notice('缺少基准，请手工输入');
          amount.value=(base*1e4*(1-v/100)).toFixed(2);amount.oninput();
        }))));
    });
    target.oninput=()=>{options.target=target.valueAsNumber;recalc();};
    box.append(line(...controls),line(field('目标利差 / bp',target),sub('默认取首券基准利差 · 目标价按国债收益率加目标利差折现，未扣本金返还')),results);
    recalc();
  }


  const holder={other_strategic:'其他战配',originator_extra:'原始权益人超额',originator_core_20:'原始权益人核心',expansion_lockup:'扩募限售'};
  function stress(d) {
    const controls=card(),result=div('rt-results');
    const dirty=tag('当前参数');
    const ver=serial;
    let revision=0;
    const params=scenario.params;
    function preview() {
      const local=++revision;
      const q={...params,months:JSON.stringify(scenario.months)};
      if (readonly) query.stress=q;
      dirty.textContent='试算中';
      clearTimeout(scenarioTimer);
      scenarioTimer=setTimeout(async()=>{
        if (serial!==ver) return;
        try {
          const data=await api('stress?'+new URLSearchParams(q));
          if (local!==revision||serial!==ver) return;
          dirty.textContent=readonly?'本地试算':'试算 · 未保存';
          paint(data);
        } catch(err) { notice(err.message); }
      },readonly?50:180);
    }
    function slider(k,name,min=0) {
      const s=input(name,'range'),value=h('b','',pct(params[k]));
      s.min=min;s.max=1;s.step=.01;s.value=params[k];
      s.oninput=()=>{params[k]=s.valueAsNumber;value.textContent=pct(params[k]);preview();};
      return h('label','rt-slider',line(name,value),s);
    }
    const active=d.pipeline.slice().sort((a,b)=>b.amount-a.amount);
    const months=d.months.filter(x=>x.offset>=0).map(x=>x.month);
    const special=line();
    function project(name) {
      options.project=name;
      const choices=['',...months],labels=['按阶段推算',...months];
      const selected=select('预期上市月',[['',labels[0]],...months],scenario.months[name]||'',change);
      const track=input('调整项目上市月','range');
      track.className='rt-month-range';
      track.min=0;track.max=months.length;track.step=1;
      const chips=line();
      function sync() {
        track.value=Math.max(0,choices.indexOf(selected.value));
        track.setAttribute('aria-valuetext',labels[+track.value]);
        chips.replaceChildren(...Object.entries(scenario.months).map(([key,m])=>btn(key+' · '+m+' ×',()=>{
          delete scenario.months[key];project(name);preview();
        })));
        chips.hidden=!chips.childElementCount;
      }
      function change(value) {
        if (value) scenario.months[name]=value;else delete scenario.months[name];
        selected.value=value;sync();preview();
      }
      track.oninput=()=>change(choices[+track.value]);
      special.replaceChildren(selected,...(readonly?[track]:[]),chips);
      sync();
    }
    const chosen=active.find(x=>x.name===options.project)||active[0];
    if (chosen) project(chosen.name);
    const actions=line(title('压力情景'),dirty);
    const events=div(''),eventTools=line();
    if (readonly) {
      actions.append(btn('恢复默认参数',()=>{
        clearTimeout(scenarioTimer);
        delete query.stress;
        return load();
      }));
      events.append(...d.events.filter(e=>e.auto).map(e=>line(tag(e.date),e.title,sub('批文提醒'))));
    }
    controls.append(actions,
      div('rt-sliders',slider('commercial','商业重合系数',.6),slider('turnover','首周换手率'),slider('other_strategic','其他战配卖出率')),
      line(sub('重点项目'),chosen&&select('重点项目',active.map(r=>[r.name,r.name+' · '+n(r.amount)+' 亿']),chosen.name,project),special),
      fold('更多参数',div('rt-sliders',...Object.entries({infra:'基础设施重合系数',float_ratio:'首发流通比例',private_expansion:'定向扩募系数',
        replied:'已回复实现率',asked:'已问询实现率',originator_extra:'超额卖出率',originator_core_20:'核心卖出率',expansion_lockup:'扩募卖出率'}).map(([k,t])=>slider(k,t))),
        check('启用盈亏修正',!!params.pnl,on=>{params.pnl=+on;preview();})));
    const holders=d.investor_structure,periods=Object.keys(holders);
    const investor=type=>{
      const names=unique(periods.flatMap(t=>Object.keys(holders[t][type]||{})));
      return card(title(type==='all'?'全部持有人':'前十大流通持有人'),table([['类别','name'],...periods.map(t=>[t,t,pp])],
        names.map(name=>({name,...Object.fromEntries(periods.map(t=>[t,holders[t][type]?.[name]]))}))));
    };
    const ex=d.expansion,days=ex.map(x=>x.month);
    const dashboard=div(''),factor=fold('脆性评分与模型口径',table([['子因子','name'],['权重','weight',pct],
      ['得分','score',v=>bar(v,n(v,1),100)],['实测','raw']],d.fragility.factors,null,{cls:'rt-factors'}),d.notes.map(t=>hint(t)));
    let full=false,last=d;
    function paint(data) {
      last=data;
      const flag=h('span',data.signal==='宽松'?'rt-down':data.signal==='温和承压'?'rt-warn':'rt-up','● '+data.signal);
      dashboard.replaceChildren(kpis([['综合压力',flag,data.as_of+' · 未来 30 天'],['一级资金需求',n(data.primary_days)+' 天',n(data.primary)+' 亿元'],
        ['解禁有效抛压',n(data.unlock_days)+' 天',n(data.unlock)+' 亿元'],['止损脆性 / 100',n(data.fragility.score,1),'20 日均额 '+n(data.adv20)+' 亿']]));
      const series=data.months.filter(m=>full||m.offset<=6);
      const detail=div('');
      const one=m=>{
        options.month=m.month;
        detail.replaceChildren(line(title(m.month+' · '+(m.offset<0?'回测':m.offset===0?'当月':'预测')),
          tag(n(m.total_days)+' 天'),sub('一级 '+n(m.primary)+' 亿 · 解禁总额 '+n(m.gross)+' 亿 · 折算 '+n(m.unlock)+' 亿 · 日均额 '+n(m.adv20)+' 亿')),
          title('发行与待上市项目'),table([['项目','name'],['阶段','stage'],['业态','sector'],['规模 / 亿','amount',v=>n(v)],
            ['落地权重','probability',pct],['流通','float_ratio',pct],['首周换手','turnover',pct],['重合','overlap',pct],['折算 / 亿','pressure',v=>n(v)]],
          m.projects,r=>r.security_id?profile(r.security_id):projectDetails(r)),
          title('解禁到期'),table([['项目','name'],['日期','date',(v,r)=>v+(r.estimated?' 预计':'')],['类别','holder_type',v=>holder[v]||v],
            ['份额 / 亿','shares_yi',v=>n(v,4)],['市值 / 亿','gross',v=>n(v)],['卖出率','sell',pct],['盈亏系数','multiplier',v=>n(v)],
            ['折算 / 亿','pressure',v=>n(v)]],m.unlocks,r=>profile(r.security_id)),
          title('行业压力 · 亿元'),table([['行业','sector'],['一级','primary',v=>n(v)],['解禁总额','gross',v=>n(v)],['有效抛压','unlock',v=>n(v)]],m.sectors));
      };
      const projectDetails=r=>slide(r.name,kv([['拟募资',n(r.amount)+' 亿元'],['阶段',r.stage],['本月权重',pct(r.probability)],['预计压力',n(r.pressure)+' 亿元']]));
      const chart=C.chart(series.map(m=>m.month),p=>[
        ...['primary_days','unlock_days'].map((k,i)=>({type:'bar',name:i?'解禁':'一级',stack:'days',barMaxWidth:42,
          data:series.map(m=>({value:m[k],itemStyle:{color:p.colors[i],opacity:m.offset>0?.62:1}}))})),
        C.line('中证全收益',series.map(m=>m.index),{yAxisIndex:1,showSymbol:true})],
        {bars:true,y:'交易日',y2:'指数',fixed:true,height:315,markers:[[data.as_of.slice(0,7),'当月']],click:e=>one(series[e.dataIndex])});
      const pick=series.find(x=>x.month===options.month)||series.find(x=>x.offset===0);
      C.dispose(result);
      result.replaceChildren(card(line(title('供给与解禁压力'),btn(full?'未来 6 个月':'展开至 12 个月',()=>{full=!full;paint(last);})),
        chart,hint('实色为历史及当月，浅色为预测。按柱查看明细，历史成交与模拟卖出率合并估算。'),
        data.gaps.map(t=>hint(t)),line(series.map(m=>btn(m.month,()=>one(m)))),detail));
      if (pick) one(pick);
    }
    paint(d);
    main.append(dashboard,factor,controls,result,
      fold('持有人结构变迁',grid(investor('all'),investor('float_top10')),hint('按半年度更新。')),
      fold('市场扩容与月度大宗交易',hint('大宗交易按东财已披露成交金额汇总，缺数留空。当月截至 '+d.as_of+'。'),grid(card(C.chart(days,()=>[C.line('总市值',ex.map(x=>x.mv)),C.line('流通市值',ex.map(x=>x.float_mv)),
        C.line('只数',ex.map(x=>x.count),{yAxisIndex:1})],{y:'亿元',y2:'只'})),
        card(C.chart(days,()=>[{name:'大宗交易额',type:'bar',data:ex.map(x=>x.block)}],{bars:true,y:'亿元'})))),
      fold('政策与批文大限',hint('挂网表 '+fmt(d.pipeline_date)+' · 注册后 180 天为提醒日，请核验实际批文。'),
        !readonly&&eventTools,events));
  }

  function kv(pairs) {
    return div('rt-kv',pairs.map(([name,v])=>div('',sub(name),div('',v instanceof Node?v:fmt(v)))));
  }
  function overview({info:x,quote:q,diagram}) {
    const allocation=[['原始权益人',x.alloc_originator_pct],['其他战配',x.alloc_other_strategic_pct],
      ['网下',x.alloc_offline_pct],['公众',x.alloc_public_pct]];
    return [line(tag(x.property_class),tag(x.sector),x.is_commercial_reit&&tag('商业不动产'),sub(x.exchange)),
      kv([['管理人',x.manager],['托管人',x.custodian],['原始权益人',x.originator],['成立 / 上市',fmt(x.establish_date)+' / '+x.listed_date],
        ['存续期限',fmt(x.tenor_years)+' 年'],['到期日',x.maturity_date],['首发规模',tip(h('span','',n(x.issue_amount_yi,3)+' 亿'),x.issue_amount_note||'首发口径')],['发行价',n(x.issue_price,3)],
        ['询价区间',n(x.subscribe_low,3)+' – '+n(x.subscribe_up,3)],['网下 / 公众有效认购',n(x.offline_sub_mult)+'× / '+n(x.public_sub_mult)+'×'],
        ['首发 / 当前份额（亿）',n(x.issue_shares_yi,4)+' / '+n(x.current_total_shares_yi,4)],['流通份额（亿）',n(x.float_shares_yi,4)],
        ['管理费率',x.fee_management],['托管费率',x.fee_custodian],['总 / 流通市值（亿）',n(q.mv)+' / '+n(q.float_mv)],
        ['下次解禁 / 流通盘',fmt(x.next_unlock_date)+' · '+pp(x.next_unlock_float_impact_pct)]]),
      (x.listing_source||x.allocation_source||x.fee_source)&&line(x.listing_source&&link(x.listing_source,'上市公告'),
        x.allocation_source&&link(x.allocation_source,'配售公告'),x.fee_source&&link(x.fee_source,'费率原文')),
      x.check_unlock&&hint('场外转托管等可能造成口径差异，解禁请核对公告。'),
      x.expansions.length>0&&card(title('扩募记录'),table([['上市日','date'],['方式','method'],['新增 / 亿份','shares_yi',v=>n(v,6)],
        ['除权日','ex_date'],['调权日','weight_date'],['市值生效','mv_date']],x.expansions)),
      card(title('发行配售 · 战配 '+pp(x.alloc_strategic_pct)),C.mount(p=>({tooltip:{trigger:'item'},
        series:[{type:'pie',radius:['45%','68%'],center:['50%','54%'],label:{show:false},
          data:allocation.filter(([,v])=>v!=null).map(([name,value])=>({name:name+' '+pp(value),value}))}]}),235),
        kv(allocation.map(([k,v])=>[k,pp(v)])),hint(x.allocation_note||'配售比例取披露值，合计可能存在舍入误差。')),
      fold('做市商 '+fmt(x.mm_total_count)+' 家 · 主做市 '+fmt(x.mm_primary_count)+' 家',table([['机构','mktmaker_name'],['类型','mktmaker_type'],['日期','data_date']],x.market_makers)),
      hint(['来源',x.dm_asof&&'DM '+x.dm_asof,x.mx_as_of&&'Choice '+x.mx_as_of,'交易所公告'].filter(Boolean).join(' · '))];
  }
  function prices({info:x,quote:q,bars,dividends}) {
    const dates=bars.map(b=>b.date),markers=bars.filter(b=>b.div||b.rights).map(b=>[b.date,b.rights?'配售':'息']);
    for (const day of unique(x.unlock_schedule.map(e=>e.date))) {
      if (day>=dates[0]&&day<=dates.at(-1)) markers.push([dates.find(t=>t>=day),'解']);
    }
    const plot=div('');
    function draw(mode) {
      C.dispose(plot);
      const candles=(b,f)=>[b.open,b.close,b.low,b.high].every(Number.isFinite)?
        [b.open,b.close,b.low,b.high].map(v=>mode==='geo'?v*b.adj_geo/b.close:v+b.cum_div):'-';
      const series=p=>[
        {name:'不复权',type:'candlestick',itemStyle:{color:p.up,color0:p.down,borderColor:p.up,borderColor0:p.down},
          data:bars.map(b=>[b.open,b.close,b.low,b.high].every(Number.isFinite)?[b.open,b.close,b.low,b.high]:'-')},
        C.line(mode==='geo'?'等比收盘':'现金加回收盘',bars.map(b=>b['adj_'+mode]),{yAxisIndex:1,lineStyle:{width:1.5,color:p.colors[2]}})];
      plot.replaceChildren(line(segment({geo:'等比后复权',add:'现金加回'},mode,draw),sub('左轴原价 · 右轴复权价')),
        C.chart(dates,series,{height:300,bars:true,y:'元',y2:'元',markers,group:'rt-reit'}),
        C.chart(dates,p=>[{type:'candlestick',name:'后复权 K 线',itemStyle:{color:p.up,color0:p.down,borderColor:p.up,borderColor0:p.down},
          data:bars.map(b=>candles(b))}],{height:230,y:'元',bars:true,markers,group:'rt-reit'}),
        C.chart(dates,()=>[{type:'bar',name:'成交额',data:bars.map(b=>b.amount==null?null:b.amount/1e4)}],{height:170,y:'万元',bars:true,group:'rt-reit'}));
    }
    draw(query.market.adj);
    return [kpis([['收盘',n(q.close,3),q.date],['等比',n(q.adj_geo,4),pct(q.ret_adj)],['现金加回',n(q.adj_add,4),pct(q.ret_raw)+' 原价'],
      ['累计分红',n(q.cum_div,5),pct(q.cum_div_rate)]]),plot,hint('近一年 · 息为除息，解为解禁。分红以明细为准，东财后复权收盘 '+n(bars.at(-1)?.fqt2,3)+' 元。'),
      title('历次分红'),table([['除息日','date'],['元 / 份','div',v=>n(v,6)],['来源','source']],[...dividends].reverse()),
      title('限售份额与解禁'),hint('预计日期取锁定期满日，实际以解除限售公告为准。'),
      table([['解禁日期','date',(v,r)=>v+(r.estimated?' 预计':'')],['份额 / 亿','shares_yi',v=>n(v,8)],
        ['类别','holder_type',v=>holder[v]||v],['持有人','holder_name'],['口径','note'],['核验','source',v=>link(v,'公告')]],x.unlock_schedule),
      kv([['当前禁售',pp(x.locked_pct)],['按台账倒推',pp(x.scheduled_locked_pct)],['DM 非流通',pp(x.dm_locked_pct)],['待解禁 / 亿份',n(x.next_unlock_shares_yi,6)]])];
  }
  function assets({info:x,weekly:w}) {
    const values=x.valuations_history, irr=w.irr_history||[];
    return [title('底层项目 · '+x.projects.length+' 项'),
      table([['项目','project_name'],['城市','city_name'],['建筑规模','building_scale'],['用地','land_usage'],
        ['权属到期日','project_ownership_end_date'],['运营期限','operation_tenor'],['地址','project_location']],x.projects,null,{cls:'rt-assets'}),
      hint('初始折现率 · '+fmt(x.initial_discount_rate_text)+'。空白字段为原表未披露或不适用。'),
      card(title('资产评估值'),C.chart(values.map(v=>v.year),()=>[{type:'bar',name:'评估值',barMaxWidth:62,
        data:values.map(v=>v.value_yi)}],{y:'亿元',height:245,bars:true,fixed:true})),
      card(title('中债估值 · '+fmt(w.irr_date)),C.chart(irr.map(v=>v[0]),()=>[C.line('IRR',irr.map(v=>rate(v[2]))),
        C.line('中债估值价格',irr.map(v=>v[1]),{yAxisIndex:1})],{y:'%',y2:'元',height:265}))];
  }
  async function profile(code,view='overview') {
    hideDrawer();
    const id=drawerId;
    slide(code,hint('正在读取档案…'));
    try {
      const data=await api('reit/'+code);
      if (id!==drawerId) return;
      function show(key) {
        const pages={overview,price:prices,assets};
        slide(data.info.name+' · '+code,segment({overview:'概览与筹码',price:'量价与分红解禁',assets:'底层资产与评估'},key,show),...pages[key](data));
      }
      show(view);
    } catch(error) {if(id===drawerId) slide(code,hint(error.message));}
  }

  function close() {
    opened=false;
    ++serial;
    clearTimeout(scenarioTimer);
    hideDrawer();C.dispose(main);
    main.replaceChildren();
    panel.hidden=true;
    if (location.hash.startsWith('#reits-')) history.replaceState(history.state,'',location.pathname+location.search);
  }
  async function open() {
    panel.hidden=false;
    opened=true;
    try {await status();} catch(error) {toolbar();notice(error.message);}
    if (opened) {
      const loading=navigate(Object.hasOwn(tabs,screen())?screen():tab);
      await loading;
    }
    return true;
  }
  if (readonly) {
    function mount() {
      document.getElementById('reits-public-root').replaceChildren(panel);
      return open();
    }
    function unmount() {
      close();
      panel.remove();
      clearTimeout(noticeTimer);
      note.hidden=true;
      note.textContent='';
      tools.replaceChildren();
      meta={};payload=scenario=undefined;shock={};
      delete query.stress;
      tab='catalog';options=defaults();blankFilters();collapsed.clear();
    }
    window.CodexReitsPublic=Object.freeze({mount,unmount});
  }
  addEventListener('hashchange',()=>{if(opened&&Object.hasOwn(tabs,screen())) navigate(screen());});
})();
