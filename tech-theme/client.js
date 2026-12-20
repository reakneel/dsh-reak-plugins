/**
 * @local/tech-theme — DSH appearance plugin.
 * Core: wallpaper, color palette and typography. No theme marketplace/platform.
 */
window.__ModuleLoader__.load({
  id: '@local/tech-theme',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const API = '/tech-theme/config'
    const KEY = 'dsh.tech-theme.appearance.v1'
    const DEFAULT = {
      palette: 'deep-space', scheme: 'dark',
      wallpaper: '', wallpaperEnabled: false, fit: 'cover',
      opacity: 0.88, surfaceOpacity: 0.72, blur: 0, scrim: 0.28,
      font: 'system', customFont: '', size: 14, weight: 400, lineHeight: 1.5,
    }
    const PALETTES = {
      'deep-space': { name: '深空蓝', dark: ['#0b0f17','#111827','#1b2839','#22d3ee','#3b82f6','#e6edf7','#9aa8bd','#64748b'], light: ['#f3f6fb','#ffffff','#eef2f8','#0891b2','#2563eb','#0f1a2b','#46566e','#94a3b8'] },
      'cyber-neon': { name: '赛博霓虹', dark: ['#0a0512','#150a24','#22103a','#e879f9','#22d3ee','#f5e9ff','#c4b5fd','#7c3aed'], light: ['#fbf7ff','#ffffff','#f3e8ff','#a21caf','#0891b2','#2e1065','#6b21a8','#c084fc'] },
      'aurora-violet': { name: '极光紫', dark: ['#0c0a1f','#151233','#1e1a44','#a78bfa','#34d399','#eceafb','#9a93d6','#6d28d9'], light: ['#f7f6ff','#ffffff','#ede9fe','#7c3aed','#059669','#1e1b4b','#4c1d95','#a78bfa'] },
      emerald: { name: '翡翠绿', dark: ['#04120d','#0a1f16','#0f2c20','#34d399','#2dd4bf','#e8f5ef','#86c8b0','#10b981'], light: ['#f2faf6','#ffffff','#e6f4ec','#059669','#0d9488','#052e1f','#065f46','#34d399'] },
      graphite: { name: '石墨灰', dark: ['#0a0a0b','#141416','#1d1d20','#e4e4e7','#a1a1aa','#f4f4f5','#a1a1aa','#52525b'], light: ['#fafafa','#ffffff','#f4f4f5','#18181b','#52525b','#18181b','#52525b','#a1a1aa'] },
      'sunset-pink': { name: '日落粉', dark: ['#160710','#251018','#341620','#f472b6','#fb923c','#fdeef5','#d69ab8','#db2777'], light: ['#fff5fa','#ffffff','#fdeaf3','#db2777','#ea580c','#500724','#831843','#f472b6'] },
    }
    const FONTS = {
      system: 'inherit',
      sans: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif',
      serif: 'Georgia, "Songti SC", "Noto Serif SC", SimSun, serif',
      mono: '"JetBrains Mono", "Cascadia Code", Consolas, monospace',
      rounded: '"Nunito", "Quicksand", "PingFang SC", "Microsoft YaHei", sans-serif',
    }
    const validPalette = (id) => Object.prototype.hasOwnProperty.call(PALETTES, id)
    function readConfig() {
      try { return { ...DEFAULT, ...JSON.parse(localStorage.getItem(KEY) || '{}') } }
      catch { return { ...DEFAULT } }
    }
    let config = readConfig()
    let appCtx = null
    let styleNode = null
    let listeners = new Set()
    let saveQueue = Promise.resolve()
    function save(next) {
      config = { ...config, ...next }
      try { localStorage.setItem(KEY, JSON.stringify(config)) }
      catch (error) { console.warn('[tech-theme] settings could not be stored (possibly quota):', error) }
      applyAll()
      listeners.forEach((fn) => fn(config))
      saveQueue = saveQueue.then(() => persistPalette()).catch(() => {})
      return saveQueue
    }
    async function persistPalette() {
      const activeTheme = config.palette + '-' + config.scheme
      try {
        const response = await fetch(API, {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ activeTheme }),
        })
        if (!response.ok) throw new Error('Host rejected palette')
      } catch (error) {
        // localStorage remains the fallback if the Host route is unavailable.
        console.warn('[tech-theme] palette persistence fallback:', error)
      }
    }
    function paletteTokens() {
      const [bg,s1,s2,accent,accent2,fg,muted,border] = PALETTES[config.palette][config.scheme]
      const rgba = (hex,a) => {
        const n = hex.slice(1)
        return 'rgba(' + [0,2,4].map(i => parseInt(n.slice(i,i+2),16)).join(',') + ',' + a + ')'
      }
      const pair = (v) => ({ light: v, dark: v })
      return {
        '--dsw-alias-bg-base': pair(bg), '--dsw-alias-bg-layer-1': pair(s1),
        '--dsw-alias-bg-layer-2': pair(s2), '--dsw-alias-bg-layer-3': pair(s2),
        '--dsw-alias-bg-overlay': pair(s1), '--dsw-alias-bg-module-platform': pair(bg),
        '--dsw-alias-border-l1': pair(rgba(border,.16)), '--dsw-alias-border-l2': pair(rgba(border,.24)),
        '--dsw-alias-border-l3': pair(rgba(border,.38)), '--dsw-alias-border-l4': pair(rgba(border,.52)),
        '--dsw-alias-border-selected': pair(accent),
        '--dsw-alias-brand-primary': pair(accent), '--dsw-alias-brand-primary-new-colorprimary-new-color': pair(accent),
        '--dsw-alias-brand-text': pair(accent), '--dsw-alias-brand-primary-invert': pair(bg),
        '--dsw-alias-button-primary-hover': pair(accent2), '--dsw-alias-button-contrast-fill': pair(accent),
        '--dsw-alias-button-info-fill': pair(accent2), '--dsw-alias-button-info-hover': pair(accent),
        '--dsw-alias-label-primary': pair(fg), '--dsw-alias-label-secondary': pair(muted),
        '--dsw-alias-label-tertiary': pair(muted), '--dsw-alias-label-on-color': pair(bg),
        '--dsw-alias-link': pair(accent2), '--dsw-alias-icon-primary': pair(fg),
        '--dsw-alias-icon-secondary': pair(muted), '--dsw-alias-control-fill': pair(s2),
        '--dsw-alias-control-border': pair(rgba(border,.5)),
      }
    }
    function applyPalette() {
      const id = config.palette + '-' + config.scheme
      try { appCtx?.theme?.setTheme(id) } catch (error) { console.warn('[tech-theme] palette activation failed:', error) }
    }
    function applyStyle() {
      const enabled = !!(config.wallpaperEnabled && config.wallpaper)
      const dark = config.scheme === 'dark'
      const [bg,surface,,accent,,,,] = PALETTES[config.palette][config.scheme]
      const [lightBg,lightSurface] = PALETTES[config.palette].light
      const [darkBg,darkSurface] = PALETTES[config.palette].dark
      const opacity = Math.max(.3,Math.min(1,Number(config.surfaceOpacity)))
      const cardOpacity = Math.min(1,opacity+.18)
      try {
        if (appCtx?.theme?.overrideTokens) {
          appCtx.theme.overrideTokens('tech-theme-wallpaper', enabled ? {
            '--dsw-alias-bg-base': { light:'rgba('+parseInt(lightBg.slice(1,3),16)+','+parseInt(lightBg.slice(3,5),16)+','+parseInt(lightBg.slice(5,7),16)+','+opacity+')', dark:'rgba('+parseInt(darkBg.slice(1,3),16)+','+parseInt(darkBg.slice(3,5),16)+','+parseInt(darkBg.slice(5,7),16)+','+opacity+')' },
            '--dsw-alias-bg-layer-1': { light:'rgba('+parseInt(lightSurface.slice(1,3),16)+','+parseInt(lightSurface.slice(3,5),16)+','+parseInt(lightSurface.slice(5,7),16)+','+cardOpacity+')', dark:'rgba('+parseInt(darkSurface.slice(1,3),16)+','+parseInt(darkSurface.slice(3,5),16)+','+parseInt(darkSurface.slice(5,7),16)+','+cardOpacity+')' },
            '--dsw-specific-sidebar-fill': { light:'rgba('+parseInt(lightBg.slice(1,3),16)+','+parseInt(lightBg.slice(3,5),16)+','+parseInt(lightBg.slice(5,7),16)+','+opacity+')', dark:'rgba('+parseInt(darkBg.slice(1,3),16)+','+parseInt(darkBg.slice(3,5),16)+','+parseInt(darkBg.slice(5,7),16)+','+opacity+')' },
          } : {})
        }
      } catch(error) { console.warn('[tech-theme] wallpaper surface tokens failed:',error) }
      let wall=document.getElementById('dsh-tech-theme-wallpaper')
      if(!enabled) { wall?.remove(); return }
      if(!wall) {
        wall=document.createElement('div'); wall.id='dsh-tech-theme-wallpaper'
        Object.assign(wall.style,{position:'fixed',inset:'0',zIndex:'-1',pointerEvents:'none',overflow:'hidden'})
        const img=document.createElement('div');img.className='tt-wall-image'
        const shade=document.createElement('div');shade.className='tt-wall-shade'
        Object.assign(img.style,{position:'absolute',inset:'0'})
        Object.assign(shade.style,{position:'absolute',inset:'0'})
        wall.append(img,shade);document.body.insertBefore(wall,document.body.firstChild)
      }
      const img=wall.querySelector('.tt-wall-image'), shade=wall.querySelector('.tt-wall-shade')
      const fit=config.fit||'cover'
      Object.assign(img.style,{
        backgroundImage:'url("'+config.wallpaper+'")',
        backgroundSize:fit==='tile'||fit==='center'?'auto':fit,
        backgroundRepeat:fit==='tile'?'repeat':'no-repeat',
        backgroundPosition:'center',
        opacity:String(Math.max(0,Math.min(1,Number(config.opacity)))),
        filter:'blur('+Math.max(0,Math.min(30,Number(config.blur)))+'px)',
        transform:Number(config.blur)>0?'scale(1.05)':'none'
      })
      const tint=dark?'0,0,0':'255,255,255'
      shade.style.background='rgba('+tint+','+Math.max(0,Math.min(.9,Number(config.scrim)))+')'
    }
    function applyAll() { applyPalette(); applyStyle() }
    function compressImage(file) {
      return new Promise((resolve,reject) => {
        const url = URL.createObjectURL(file)
        const img = new Image()
        img.onload = () => {
          const scale = Math.min(1, 1920 / Math.max(img.width,img.height))
          const canvas = document.createElement('canvas')
          canvas.width = Math.round(img.width*scale); canvas.height = Math.round(img.height*scale)
          const ctx = canvas.getContext('2d')
          ctx.drawImage(img,0,0,canvas.width,canvas.height)
          URL.revokeObjectURL(url)
          resolve(canvas.toDataURL('image/webp',.82))
        }
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('图片无法读取')) }
        img.src = url
      })
    }
    function Section() {
      const [value,setValue] = React.useState({ ...config })
      const [status,setStatus] = React.useState('')
      const [busy,setBusy] = React.useState(false)
      const fileRef = React.useRef(null)
      React.useEffect(() => {
        const sync = (v) => setValue({ ...v })
        listeners.add(sync)
        return () => listeners.delete(sync)
      }, [])
      const patch = (p) => save(p)
      const field = (label, control, hint) => h('label',{className:'tt-field'},
        h('span',null,label),control,hint ? h('small',null,hint) : null)
      const select = (v,opts,onChange) => h('select',{value:v,onChange:e=>onChange(e.target.value)},...opts.map(([id,name])=>h('option',{key:id,value:id},name)))
      const range = (v,min,max,step,onChange) => h('input',{type:'range',min,max,step,value:v,onChange:e=>onChange(Number(e.target.value))})
      const button = (label,fn,disabled=false) => h('button',{type:'button',onClick:fn,disabled},label)
      const upload = async (e) => {
        const file=e.target.files?.[0]; e.target.value=''
        if(!file)return
        if(!file.type.startsWith('image/')){setStatus('请选择图片文件');return}
        setBusy(true);setStatus('正在处理壁纸…')
        try { const data=await compressImage(file); await patch({wallpaper:data,wallpaperEnabled:true});setStatus('壁纸已应用并保存') }
        catch(err){setStatus(err.message || '壁纸处理失败')}
        finally{setBusy(false)}
      }
      const p = PALETTES[value.palette] || PALETTES['deep-space']
      const swatches = p[value.scheme]
      return h('div',{className:'tt-page'},
        h('div',{className:'tt-group'},
          h('h3',null,'配色'),
          field('配色方案',select(value.palette,Object.entries(PALETTES).map(([id,x])=>[id,x.name]),v=>patch({palette:v}))),
          field('明暗模式',select(value.scheme,[['dark','深色'],['light','浅色']],v=>patch({scheme:v}))),
          h('div',{className:'tt-swatches'},...swatches.map((c,i)=>h('i',{key:i,style:{background:c}})))
        ),
        h('div',{className:'tt-group'},
          h('h3',null,'壁纸'),
          h('input',{ref:fileRef,type:'file',accept:'image/*',hidden:true,onChange:upload}),
          value.wallpaper ? h('img',{className:'tt-preview',src:value.wallpaper,alt:'壁纸预览'}) : h('div',{className:'tt-empty'},'尚未选择壁纸'),
          h('div',{className:'tt-actions'},button(busy?'处理中…':'选择壁纸',()=>fileRef.current?.click(),busy),button('移除壁纸',()=>patch({wallpaper:'',wallpaperEnabled:false}),!value.wallpaper)),
          field('背景显示',select(value.fit,[['cover','铺满'],['contain','完整显示'],['tile','平铺']],v=>patch({fit:v}))),
          field('壁纸透明度',range(value.opacity,0,1,.05,v=>patch({opacity:v}))),
          field('界面表面透明度',range(value.surfaceOpacity,.3,1,.05,v=>patch({surfaceOpacity:v}))),
          field('背景遮罩',range(value.scrim,0,.9,.05,v=>patch({scrim:v}))),
          field('模糊程度',range(value.blur,0,30,1,v=>patch({blur:v}))),
          h('label',{className:'tt-check'},h('input',{type:'checkbox',checked:value.wallpaperEnabled,onChange:e=>patch({wallpaperEnabled:e.target.checked})}),'启用壁纸')
        ),
        h('div',{className:'tt-group'},
          h('h3',null,'字体'),
          field('字体类型',select(value.font,[['system','跟随系统'],['sans','无衬线'],['serif','衬线'],['mono','等宽'],['rounded','圆润'],['custom','自定义字体']],v=>patch({font:v}))),
          value.font==='custom' ? field('字体名称',h('input',{value:value.customFont,onChange:e=>patch({customFont:e.target.value}),placeholder:'填写系统已安装的字体名称'})) : null,
          field('字号',range(value.size,12,20,1,v=>patch({size:v}))),
          field('字重',select(String(value.weight),[['300','Light'],['400','Regular'],['500','Medium'],['600','Semibold'],['700','Bold']],v=>patch({weight:Number(v)}))),
          field('行高',range(value.lineHeight,1.2,2,.05,v=>patch({lineHeight:v}))),
        ),
        status ? h('div',{className:'tt-status'},status) : null,
        h('div',{className:'tt-note'},'壁纸、配色和字体可以独立组合。设置自动保存在当前浏览器配置中。')
      )
    }
    const CSS = `
.tt-page{display:flex;flex-direction:column;gap:14px;padding:4px 0;color:var(--dsw-alias-label-primary)}
.tt-group{display:flex;flex-direction:column;gap:9px;padding:13px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-1)}
.tt-group h3{font-size:14px;font-weight:650;margin:0 0 2px}
.tt-field{display:flex;flex-direction:column;gap:6px;font-size:12px;color:var(--dsw-alias-label-secondary)}
.tt-field select,.tt-field input:not([type=range]){width:100%;box-sizing:border-box;padding:8px 9px;border:1px solid var(--dsw-alias-border-l2);border-radius:7px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.tt-field input[type=range]{width:100%;accent-color:var(--dsw-alias-brand-primary)}
.tt-field small{opacity:.7}
.tt-swatches{display:flex;gap:6px}.tt-swatches i{width:28px;height:24px;border-radius:6px;border:1px solid var(--dsw-alias-border-l2)}
.tt-preview{width:100%;max-height:150px;object-fit:cover;border-radius:8px}
.tt-empty{padding:20px;border:1px dashed var(--dsw-alias-border-l2);border-radius:8px;text-align:center;font-size:12px;opacity:.65}
.tt-actions{display:flex;gap:8px}.tt-actions button{flex:1;padding:8px;border:1px solid var(--dsw-alias-border-l2);border-radius:7px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);cursor:pointer}
.tt-actions button:disabled{opacity:.5}.tt-check{display:flex;align-items:center;gap:8px;font-size:12px}
.tt-status,.tt-note{font-size:11px;line-height:1.5;color:var(--dsw-alias-label-secondary)}
`
    return {
      inject: ['slots','theme'],
      async apply(ctx) {
        appCtx = ctx
        for (const [id,palette] of Object.entries(PALETTES)) {
          for (const scheme of ['dark','light']) {
            const [background,surface,surface2,accent,accent2,text,muted,border] = palette[scheme]
            try {
              ctx.theme.register({ id:id+'-'+scheme, colorScheme:scheme, tokens: {
                '--dsw-alias-bg-base':background,'--dsw-alias-bg-layer-1':surface,
                '--dsw-alias-bg-layer-2':surface2,'--dsw-alias-bg-layer-3':surface2,
                '--dsw-alias-border-l2':border,'--dsw-alias-border-selected':accent,
                '--dsw-alias-brand-primary':accent,'--dsw-alias-label-primary':text,
                '--dsw-alias-label-secondary':muted,'--dsw-alias-link':accent2,
              }})
            } catch(error) { console.warn('[tech-theme] palette registration failed:',id,scheme,error) }
          }
        }
        const style=document.createElement('style');style.id='dsh-tech-theme-settings';style.textContent=CSS;document.head.appendChild(style)
        ctx.slots.inject('settings.section',()=>ctx.slots.register({
          name:'settings.section',id:'tech-theme',order:45,label:()=> '外观 / Appearance'
        },Section))
        applyAll()
        // Load the Host's last selected palette if local browser storage is empty.
        try {
          const response=await fetch(API)
          const saved=await response.json()
          const match=/^(.+)-(dark|light)$/.exec(saved.activeTheme || '')
          if(match && validPalette(match[1]) && !localStorage.getItem(KEY)) {
            config={...config,palette:match[1],scheme:match[2]}
            localStorage.setItem(KEY,JSON.stringify(config))
            applyAll()
          }
        } catch {}
        ctx.effect(()=>()=>{
          document.getElementById('dsh-tech-theme-wallpaper')?.remove()
          document.getElementById('dsh-tech-theme-scrim')?.remove()
          style.remove()
        },'tech-theme: appearance cleanup')
      }
    }
  }
})
