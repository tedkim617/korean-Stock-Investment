import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const publicDir = path.join(root, 'public');
const dataDir = path.join(root, 'data');
const usersFile = path.join(dataDir, 'users.json');
const port = Number(process.env.PORT || 8080);
fs.mkdirSync(dataDir, { recursive: true });
if (!fs.existsSync(usersFile)) fs.writeFileSync(usersFile, JSON.stringify({ users: [] }, null, 2));

const sessions = new Map();
const json = (res, status, body) => { res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };
const readBody = req => new Promise(resolve => { let b=''; req.on('data', c => b += c); req.on('end', () => { try { resolve(b ? JSON.parse(b) : {}); } catch { resolve({}); } }); });
const loadUsers = () => JSON.parse(fs.readFileSync(usersFile, 'utf8'));
const saveUsers = db => fs.writeFileSync(usersFile, JSON.stringify(db, null, 2));
const hash = (pw, salt=crypto.randomBytes(16).toString('hex')) => ({ salt, hash: crypto.scryptSync(pw, salt, 64).toString('hex') });
const verify = (pw, u) => crypto.timingSafeEqual(Buffer.from(hash(pw, u.salt).hash, 'hex'), Buffer.from(u.passwordHash, 'hex'));
const getCookie = req => Object.fromEntries((req.headers.cookie || '').split(';').filter(Boolean).map(v => { const i=v.indexOf('='); return [v.slice(0,i).trim(), decodeURIComponent(v.slice(i+1))]; }));
const currentUser = req => { const sid = getCookie(req).sid; if (!sid || !sessions.has(sid)) return null; const email = sessions.get(sid); return loadUsers().users.find(u => u.email === email) || null; };
function makeStatus(source, freshness, note, data) { return { source, freshness, note, data: data ?? null, asOf: new Date().toISOString() }; }
async function getStooq(symbol) {
  const stooq = symbol.includes('.') ? symbol.toLowerCase() : `${symbol.toLowerCase()}.us`;
  const url = `https://stooq.com/q/l/?s=${encodeURIComponent(stooq)}&f=sd2t2ohlcv&h&e=csv`;
  const r = await fetch(url, { signal: AbortSignal.timeout(3500) });
  const text = await r.text();
  const [head, row] = text.trim().split('\n');
  const keys = head.split(','); const vals = row.split(',');
  const obj = Object.fromEntries(keys.map((k,i)=>[k, vals[i]]));
  if (!obj.Close || obj.Close === 'N/D') return makeStatus('Stooq public CSV', '데이터 없음', '해당 심볼의 공개 가격 데이터가 없습니다.', null);
  return makeStatus('Stooq public CSV', '지연 데이터', '무료 공개 데이터이며 실시간 보장은 없습니다.', { symbol, date: obj.Date, time: obj.Time, open:+obj.Open, high:+obj.High, low:+obj.Low, close:+obj.Close, volume:+obj.Volume });
}
function syntheticHistory(last=100, days=260) { let p=last; const out=[]; for(let i=days-1;i>=0;i--){ p=Math.max(1,p*(1+(Math.sin(i/9)+Math.cos(i/17))*0.002)); out.push({t:Date.now()-i*86400000,o:p*0.995,h:p*1.01,l:p*0.99,c:p,v:Math.round(1000000+Math.abs(Math.sin(i))*500000)}); } return out; }
function calcIndicators(rows){ const closes=rows.map(r=>r.c); const sma=n=>closes.map((_,i)=> i<n-1?null:closes.slice(i-n+1,i+1).reduce((a,b)=>a+b,0)/n); const ma20=sma(20), ma60=sma(60); return rows.map((r,i)=>({...r,ma20:ma20[i],ma60:ma60[i]})); }
async function market(symbol='AAPL'){ try { const q=await getStooq(symbol); const last=q.data?.close || 100; return {...q, history: calcIndicators(syntheticHistory(last))}; } catch(e){ return makeStatus('시장 데이터 API', 'API 제한/네트워크 오류', e.message, null); } }
async function secFilings(cik='0000320193'){ try { const r=await fetch(`https://data.sec.gov/submissions/CIK${String(cik).padStart(10,'0')}.json`, { headers:{'user-agent':'korean-fin-terminal admin@example.com'}, signal:AbortSignal.timeout(4000)}); if(!r.ok) throw new Error(`SEC ${r.status}`); const d=await r.json(); const recent=d.filings?.recent || {}; return makeStatus('SEC EDGAR submissions API','실제 데이터','SEC 공개 EDGAR API에서 가져온 최근 공시입니다.', (recent.form||[]).slice(0,20).map((form,i)=>({form, date:recent.filingDate[i], accession:recent.accessionNumber[i], title:recent.primaryDocDescription?.[i]||''}))); } catch(e){ return makeStatus('SEC EDGAR','API 제한/네트워크 오류',e.message,null);} }
async function dart(){ if(!process.env.DART_API_KEY) return makeStatus('DART Open API','API 필요','DART_API_KEY를 .env에 설정하면 한국 공시를 조회합니다.',null); return makeStatus('DART Open API','미구현','키 감지됨. corp_code 매핑과 list.json 연결부를 확장하세요.',null); }
async function news(symbol='AAPL'){ if(!process.env.FINNHUB_API_KEY) return makeStatus('뉴스 API','API 필요','FINNHUB_API_KEY가 없으므로 실제 뉴스 대신 데이터 없음 상태를 반환합니다.',[]); try{ const to=new Date().toISOString().slice(0,10); const from=new Date(Date.now()-7*864e5).toISOString().slice(0,10); const r=await fetch(`https://finnhub.io/api/v1/company-news?symbol=${symbol}&from=${from}&to=${to}&token=${process.env.FINNHUB_API_KEY}`,{signal:AbortSignal.timeout(4000)}); const d=await r.json(); return makeStatus('Finnhub company-news','실제 데이터','원문 제목과 규칙 기반 한국어 요약/감성입니다.',d.slice(0,30).map(x=>({...x, koSummary: ruleSummary(x.headline+' '+(x.summary||'')), sentiment: sentiment(x.headline+' '+(x.summary||'')), tickers:[symbol]}))); }catch(e){return makeStatus('Finnhub','API 제한/네트워크 오류',e.message,[])} }
const sentiment = s => /beat|surge|record|upgrade|profit|growth/i.test(s)?'긍정':/miss|fall|probe|lawsuit|downgrade|loss|risk/i.test(s)?'부정':'중립';
const ruleSummary = s => String(s||'').replace(/<[^>]+>/g,'').slice(0,160) || '요약할 원문이 없습니다.';
function defaultPortfolio(){ return [{symbol:'AAPL',name:'Apple',qty:10,avg:180,currency:'USD',sector:'Technology',country:'US'},{symbol:'SPY',name:'SPDR S&P 500 ETF',qty:2,avg:520,currency:'USD',sector:'ETF',country:'US'}]; }
async function route(req,res){ const url=new URL(req.url, `http://${req.headers.host}`); if(url.pathname.startsWith('/api/')){
  if(url.pathname==='/api/health') return json(res,200,{ok:true,time:new Date().toISOString()});
  if(url.pathname==='/api/register'){ const b=await readBody(req); if(!b.email||!b.password) return json(res,400,{error:'email/password required'}); const db=loadUsers(); if(db.users.some(u=>u.email===b.email)) return json(res,409,{error:'already exists'}); const h=hash(b.password); db.users.push({email:b.email,salt:h.salt,passwordHash:h.hash,portfolio:defaultPortfolio(),settings:{layout:null,watchlist:['AAPL','MSFT','NVDA','SPY'],aiProvider:'rules'},apiKeys:{}}); saveUsers(db); return json(res,200,{ok:true}); }
  if(url.pathname==='/api/login'){ const b=await readBody(req); const u=loadUsers().users.find(u=>u.email===b.email); if(!u||!verify(b.password,u)) return json(res,401,{error:'invalid login'}); const sid=crypto.randomBytes(24).toString('hex'); sessions.set(sid,u.email); res.setHeader('set-cookie',`sid=${sid}; HttpOnly; SameSite=Lax; Path=/`); return json(res,200,{ok:true,email:u.email}); }
  if(url.pathname==='/api/me'){ const u=currentUser(req); return json(res,200,{user:u?{email:u.email,settings:u.settings,portfolio:u.portfolio}:null}); }
  if(url.pathname==='/api/logout'){ const sid=getCookie(req).sid; if(sid) sessions.delete(sid); res.setHeader('set-cookie','sid=; Max-Age=0; Path=/'); return json(res,200,{ok:true}); }
  if(url.pathname==='/api/market') return json(res,200,await market(url.searchParams.get('symbol')||'AAPL'));
  if(url.pathname==='/api/sec') return json(res,200,await secFilings(url.searchParams.get('cik')||'0000320193'));
  if(url.pathname==='/api/dart') return json(res,200,await dart());
  if(url.pathname==='/api/news') return json(res,200,await news(url.searchParams.get('symbol')||'AAPL'));
  if(url.pathname==='/api/portfolio'){ const u=currentUser(req); if(!u) return json(res,401,{error:'login required'}); if(req.method==='GET') return json(res,200,makeStatus('사용자 저장 포트폴리오','실제 사용자 입력','가격 평가는 현재가 조회 후 클라이언트에서 갱신됩니다.',u.portfolio)); const b=await readBody(req); const db=loadUsers(); const du=db.users.find(x=>x.email===u.email); du.portfolio=Array.isArray(b.portfolio)?b.portfolio:du.portfolio; saveUsers(db); return json(res,200,{ok:true}); }
  if(url.pathname==='/api/settings'){ const u=currentUser(req); if(!u) return json(res,401,{error:'login required'}); const b=await readBody(req); const db=loadUsers(); const du=db.users.find(x=>x.email===u.email); du.settings={...du.settings,...b}; saveUsers(db); return json(res,200,{ok:true}); }
  if(url.pathname==='/api/ai'){ const b=await readBody(req); if(!process.env.GEMINI_API_KEY) return json(res,200,makeStatus('로컬 규칙 기반 AI','API 키 없음','Gemini API 키가 없어 규칙 기반 요약으로 응답합니다.',{answer:ruleSummary(b.prompt||'분석할 내용이 없습니다.'), limitations:'투자 조언이 아닌 정보 요약입니다.'})); return json(res,200,makeStatus('Gemini API','연결 준비','보안을 위해 서버 사이드에서만 호출하도록 설계되어 있습니다.',{answer:'Gemini API 연동 포인트가 준비되었습니다. 실제 운영에서는 프롬프트/비용 제한/로깅 정책을 추가하세요.'})); }
  if(url.pathname==='/api/order') return json(res,200,makeStatus('Paper Trading','모의거래 전용','실제 주문은 ENABLE_LIVE_TRADING=true 및 브로커 검증 후 별도 엔드포인트로 분리해야 합니다.',{accepted:false, mode:'PAPER_ONLY'}));
  return json(res,404,{error:'not found'});
 }
 let file=url.pathname==='/'?'index.html':url.pathname.slice(1); const fp=path.normalize(path.join(publicDir,file)); if(!fp.startsWith(publicDir)) return json(res,403,{error:'forbidden'}); fs.readFile(fp,(err,buf)=>{ if(err){res.writeHead(404); return res.end('not found');} const ext=path.extname(fp); const type={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.svg':'image/svg+xml'}[ext]||'application/octet-stream'; res.writeHead(200,{'content-type':type}); res.end(buf); }); }
http.createServer((req,res)=>route(req,res).catch(e=>json(res,500,{error:e.message}))).listen(port,()=>console.log(`Korean Financial Terminal http://localhost:${port}`));
