/* Local ECharts 5 adapter. Tooltips stay in canvas so workbook text is never HTML. */
(() => {
  'use strict';
  const active = new Map();
  const css = key => getComputedStyle(document.documentElement).getPropertyValue('--' + key).trim();
  function palette() {
    const dark = getComputedStyle(document.documentElement).colorScheme === 'dark';
    const colors = [210, 12, 164, 272, 39, 333, 191, 86, 226, 300, 113, 52, 244, 345]
      .map(h => 'hsl(' + h + ',62%,' + (dark ? 66 : 42) + '%)');
    return {colors, text:css('text'), muted:css('muted'), line:css('line'), page:css('page'),
      accent:css('accent'), up:css('danger'), down:colors[0], dark};
  }
  function paint(node) {
    const entry = active.get(node);
    if (!entry || !node.offsetWidth || !node.offsetHeight) return;
    if (!entry.instance) {
      entry.instance = echarts.init(node);
      if (entry.click) entry.instance.on('click', entry.click);
      if (entry.group) {
        entry.instance.group = entry.group;
        echarts.connect(entry.group);
      }
    }
    const chart = entry.instance, p = palette(), opt = entry.options(p);
    const style = {color:p.text, fontFamily:getComputedStyle(node).fontFamily,
      fontSize:Math.min(16, Math.max(11, parseFloat(css('font-ui')) || 12))};
    chart.setOption({
      animation:false, color:p.colors, textStyle:style, grid:{left:8,right:18,top:52,bottom:40,containLabel:true},
      legend:{type:'scroll',left:0,right:0,top:0,itemWidth:18,itemHeight:9,textStyle:style,pageTextStyle:style},
      ...opt,
      tooltip:{trigger:'axis', renderMode:'richText', confine:true, backgroundColor:p.page,
        borderColor:p.line, textStyle:style, valueFormatter:v => Number.isFinite(v) ? +v.toFixed(4) : '—', ...opt.tooltip},
    }, true);
  }
  const observer = new ResizeObserver(items => {
    for (const {target} of items) {
      const chart = active.get(target)?.instance;
      if (chart && target.offsetWidth) chart.resize();
      else paint(target);
    }
  });
  function mount(options, height = 330, click, group) {
    const node = document.createElement('div');
    node.className = 'rt-plot';
    node.style.height = height + 'px';
    active.set(node,{options,click,group});
    observer.observe(node);
    return node;
  }
  function dispose(root) {
    for (const [node, entry] of active) {
      if (!root.contains(node)) continue;
      observer.unobserve(node);
      entry.instance?.dispose();
      active.delete(node);
    }
  }
  function axis(p, name = '', extra = {}) {
    return {type:'value', scale:true, name, nameGap:9, nameTextStyle:{color:p.muted},
      axisLine:{lineStyle:{color:p.line}},axisLabel:{color:p.muted,hideOverlap:true},
      splitLine:{lineStyle:{color:p.line}},...extra};
  }
  function category(p, dates) {
    return axis(p,'',{type:'category',data:dates,boundaryGap:false,splitLine:{show:false},axisTick:{show:false}});
  }
  function line(name, data, extra = {}) {
    return {name,type:'line',data,showSymbol:false,symbolSize:5,lineStyle:{width:1.9},
      emphasis:{focus:'series'},connectNulls:false,...extra};
  }
  function chart(dates, series, cfg = {}) {
    return mount(p => {
      const items = series(p);
      const markers = (cfg.markers || []).filter(([d]) => dates.includes(d));
      if (items.length && markers.length) {
        const old = items[0].markLine?.data || [];
        items[0].markLine = {silent:true,symbol:'none',lineStyle:{type:'dashed',color:p.muted},
          label:{position:'insideEndTop',color:p.muted,formatter:'{b}'},
          data:[...old,...markers.map(([xAxis,name])=>({xAxis,name}))]};
      }
      return {xAxis:{...category(p,dates),boundaryGap:!!cfg.bars}, yAxis:[axis(p,cfg.y),...(cfg.y2 ? [axis(p,cfg.y2,{splitLine:{show:false}})] : [])],
        dataZoom:cfg.fixed ? [] : [{type:'inside',zoomOnMouseWheel:'ctrl',moveOnMouseMove:true},
          {type:'slider',height:15,bottom:4,borderColor:p.line,textStyle:{color:p.muted},showDetail:false}],
        series:items};
    },cfg.height,cfg.click,cfg.group);
  }
  function scatter(dots, x, y, click) {
    return mount(p=>({legend:{show:false},tooltip:{trigger:'item',formatter:item =>
      item.name+'\n'+x+'  '+item.value[0].toFixed(2)+'\n'+y+'  '+item.value[1].toFixed(2)},
      grid:{left:14,right:20,top:38,bottom:36,containLabel:true},
      xAxis:axis(p,x,{nameLocation:'middle',nameGap:24}),yAxis:axis(p,y),
      series:[{type:'scatter',data:dots.map(d=>({...d,itemStyle:{color:p.colors[d.group || 0]}})),
        symbolSize:v=>Math.max(8,Math.min(30,Math.sqrt(v[2] || 6)*3)),labelLayout:{hideOverlap:true},
        label:{show:true,position:'top',formatter:'{b}',color:p.text,fontSize:10}}]}),310,click);
  }
  function highlight(node,name) {
    const instance = active.get(node)?.instance;
    instance?.dispatchAction({type:'downplay'});
    instance?.dispatchAction({type:'highlight',seriesName:name});
  }
  for (const event of ['yzquant:theme','yzquant:font']) {
    addEventListener(event,()=>requestAnimationFrame(()=>active.forEach((_,n)=>paint(n))));
  }
  window.ReitsCharts = {chart,line,mount,dispose,axis,category,scatter,highlight};
})();
