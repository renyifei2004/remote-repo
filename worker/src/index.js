const OWNER = "renyifei2004";
const REPO = "remote-repo";
const BRANCH = "main";
const COOKIE = "memt_ws_session";

function cors(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = origin === env.ALLOWED_ORIGIN;
  return {
    "Access-Control-Allow-Origin": allowed ? origin : env.ALLOWED_ORIGIN,
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin"
  };
}
function json(data, status=200, request, env) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {"Content-Type":"application/json; charset=utf-8", ...cors(request,env)}
  });
}
function cookieValue(request, name) {
  const raw = request.headers.get("Cookie") || "";
  const entry = raw.split(";").map(x=>x.trim()).find(x=>x.startsWith(name+"="));
  return entry ? decodeURIComponent(entry.slice(name.length+1)) : "";
}
function setCookie(name,value,maxAge) {
  return name+"="+encodeURIComponent(value)+"; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age="+maxAge;
}
function clearCookie(name) {
  return name+"=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0";
}
function randomId() { return crypto.randomUUID().replace(/-/g,""); }
function safeReturn(value, env) {
  try {
    const target = new URL(value || env.PAGES_URL);
    const base = new URL(env.PAGES_URL);
    if (target.origin === base.origin && target.pathname.startsWith(base.pathname)) return target.toString();
  } catch {}
  return env.PAGES_URL;
}
function validPath(path) {
  if (typeof path !== "string" || !path.startsWith("docs/") || path.length > 220) return false;
  const parts = path.split("/");
  return parts.every(p => p && p !== "." && p !== "..") && !path.includes("\\");
}
function encodePath(path) { return path.split("/").map(encodeURIComponent).join("/"); }
function decodeContent(base64) {
  const binary = atob((base64 || "").replace(/\s/g,""));
  const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}
function encodeContent(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (let i=0;i<bytes.length;i+=0x8000) binary += String.fromCharCode(...bytes.subarray(i,i+0x8000));
  return btoa(binary);
}
async function github(path, token, init={}) {
  const headers = {
    "Accept":"application/vnd.github+json",
    "X-GitHub-Api-Version":"2022-11-28",
    "User-Agent":"MemT-Edge-Research-Workspace",
    ...(token ? {"Authorization":"Bearer "+token} : {}),
    ...(init.body ? {"Content-Type":"application/json"} : {})
  };
  return fetch("https://api.github.com"+path, {...init, headers:{...headers,...(init.headers||{})}});
}
async function getSession(request, env) {
  const auth = request.headers.get("Authorization") || "";
  const id = auth.startsWith("Bearer ") ? auth.slice(7) : cookieValue(request, COOKIE);
  if (!id) return null;
  const row = await env.DB.prepare("SELECT session_id, access_token, login, expires_at FROM sessions WHERE session_id = ?")
    .bind(id).first();
  if (!row || row.expires_at < Math.floor(Date.now()/1000)) {
    if (row) await env.DB.prepare("DELETE FROM sessions WHERE session_id = ?").bind(id).run();
    return null;
  }
  return row;
}
async function requireOwner(request, env) {
  const session = await getSession(request, env);
  if (!session || session.login.toLowerCase() !== OWNER.toLowerCase()) return null;
  return session;
}
async function getFile(path, token) {
  const response = await github("/repos/"+OWNER+"/"+REPO+"/contents/"+encodePath(path)+"?ref="+BRANCH, token);
  if (!response.ok) return {response};
  const data = await response.json();
  if (Array.isArray(data)) return {directory:true, data};
  return {data, content:decodeContent(data.content || "")};
}
async function writeFile(path, content, message, token) {
  const existing = await getFile(path, token);
  if (existing.response && existing.response.status !== 404) {
    const err = await existing.response.text();
    throw new Error("读取目标文件失败："+err.slice(0,300));
  }
  const payload = {message, content:encodeContent(content), branch:BRANCH};
  if (existing.data && existing.data.sha) payload.sha = existing.data.sha;
  const response = await github("/repos/"+OWNER+"/"+REPO+"/contents/"+encodePath(path), token, {
    method:"PUT", body:JSON.stringify(payload)
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || "GitHub 写入失败");
  return result.commit && result.commit.sha;
}
async function deleteOne(path, token) {
  const existing = await getFile(path, token);
  if (!existing.data || !existing.data.sha) throw new Error("找不到文件："+path);
  const response = await github("/repos/"+OWNER+"/"+REPO+"/contents/"+encodePath(path), token, {
    method:"DELETE",
    body:JSON.stringify({message:"Delete "+path, sha:existing.data.sha, branch:BRANCH})
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || "删除失败");
}
async function getTree(token) {
  const response = await github("/repos/"+OWNER+"/"+REPO+"/git/trees/"+BRANCH+"?recursive=1", token);
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || "读取仓库目录失败");
  return (data.tree || []).filter(x=>x.type==="blob" && x.path.startsWith("docs/"));
}
async function verifyTurnstile(token, request, env) {
  if (!env.TURNSTILE_SECRET_KEY || !env.TURNSTILE_SITE_KEY || !token) return false;
  const form = new FormData();
  form.append("secret", env.TURNSTILE_SECRET_KEY);
  form.append("response", token);
  const ip = request.headers.get("CF-Connecting-IP");
  if (ip) form.append("remoteip", ip);
  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {method:"POST",body:form});
  const result = await response.json();
  return !!result.success && (!result.hostname || result.hostname === new URL(env.PAGES_URL).hostname);
}
async function ipHash(request) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip+"|memt-edge-comments"));
  return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,"0")).join("");
}
async function handleComments(request, env, url) {
  if (request.method === "GET") {
    const path = url.searchParams.get("path") || "";
    if (!validPath(path)) return json({error:"无效文档路径"},400,request,env);
    const result = await env.DB.prepare(
      "SELECT id, doc_path, anchor_type, anchor_text, heading, body, author_name, parent_id, status, created_at FROM comments WHERE doc_path = ? ORDER BY created_at ASC"
    ).bind(path).all();
    return json({comments:result.results || []},200,request,env);
  }
  if (request.method !== "POST") return json({error:"Method not allowed"},405,request,env);
  const body = await request.json().catch(()=>null);
  if (!body || !validPath(body.path)) return json({error:"无效文档路径"},400,request,env);
  const author = String(body.authorName || "").trim().slice(0,40);
  const text = String(body.body || "").trim();
  const type = ["document","section","selection"].includes(body.anchorType) ? body.anchorType : "document";
  if (!author || !text || text.length > 2500) return json({error:"请填写称呼和评论，评论最多 2500 字符"},400,request,env);
  if (!await verifyTurnstile(body.turnstileToken,request,env)) return json({error:"防垃圾验证未通过，请完成人机验证后重试"},403,request,env);
  const hash = await ipHash(request);
  const since = new Date(Date.now()-10*60*1000).toISOString();
  const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM comments WHERE ip_hash = ? AND created_at > ?")
    .bind(hash,since).first();
  if ((count && count.n || 0) >= 5) return json({error:"提交过于频繁，请稍后再试"},429,request,env);
  let parentId = body.parentId ? String(body.parentId) : null;
  if (parentId) {
    const parent = await env.DB.prepare("SELECT id, doc_path FROM comments WHERE id = ?").bind(parentId).first();
    if (!parent || parent.doc_path !== body.path) return json({error:"回复目标不存在"},404,request,env);
  }
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  await env.DB.prepare(
    "INSERT INTO comments (id,doc_path,anchor_type,anchor_text,heading,body,author_name,parent_id,status,ip_hash,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)"
  ).bind(id,body.path,type,String(body.anchorText||"").slice(0,1000),String(body.heading||"").slice(0,200),text,author,parentId,"open",hash,createdAt).run();
  return json({comment:{id,doc_path:body.path,anchor_type:type,anchor_text:String(body.anchorText||"").slice(0,1000),heading:String(body.heading||"").slice(0,200),body,author_name:author,parent_id:parentId,status:"open",created_at:createdAt}},201,request,env);
}
async function handle(request, env) {
  const url = new URL(request.url);
  if (request.method === "OPTIONS") return new Response(null,{status:204,headers:cors(request,env)});

  if (url.pathname === "/auth/github") {
    if (!env.GITHUB_OAUTH_CLIENT_ID) return new Response("GitHub OAuth 尚未配置", {status:503});
    const state = randomId();
    const returnTo = safeReturn(url.searchParams.get("returnTo"),env);
    const callback = url.origin+"/auth/callback";
    const auth = new URL("https://github.com/login/oauth/authorize");
    auth.searchParams.set("client_id",env.GITHUB_OAUTH_CLIENT_ID);
    auth.searchParams.set("redirect_uri",callback);
    auth.searchParams.set("scope","public_repo");
    auth.searchParams.set("state",state);
    auth.searchParams.set("allow_signup","false");
    const headers = new Headers({"Location":auth.toString()});
    headers.append("Set-Cookie",setCookie("memt_oauth_state",state,600));
    headers.append("Set-Cookie",setCookie("memt_return",returnTo,600));
    return new Response(null,{status:302,headers});
  }

  if (url.pathname === "/auth/callback") {
    const state = url.searchParams.get("state") || "";
    const savedState = cookieValue(request,"memt_oauth_state");
    if (!state || state !== savedState) return new Response("OAuth state 校验失败，请重新登录。",{status:400});
    if (!env.GITHUB_OAUTH_CLIENT_ID || !env.GITHUB_OAUTH_CLIENT_SECRET) return new Response("GitHub OAuth 凭据尚未配置。",{status:503});
    const code = url.searchParams.get("code");
    const exchange = await fetch("https://github.com/login/oauth/access_token",{
      method:"POST",headers:{"Accept":"application/json","Content-Type":"application/json"},
      body:JSON.stringify({client_id:env.GITHUB_OAUTH_CLIENT_ID,client_secret:env.GITHUB_OAUTH_CLIENT_SECRET,code})
    });
    const tokenData = await exchange.json();
    if (!tokenData.access_token) return new Response("GitHub 授权失败："+(tokenData.error_description||tokenData.error||"unknown"),{status:400});
    const userResponse = await fetch("https://api.github.com/user",{headers:{"Authorization":"Bearer "+tokenData.access_token,"Accept":"application/vnd.github+json","User-Agent":"MemT-Edge-Workspace"}});
    const user = await userResponse.json();
    if (!user.login || user.login.toLowerCase() !== OWNER.toLowerCase()) return new Response("该账号没有项目管理权限。",{status:403});
    const id = randomId();
    const exchangeCode = randomId();
    const expires = Math.floor(Date.now()/1000)+60*60*24*30;
    await env.DB.prepare("INSERT INTO sessions (session_id,access_token,login,expires_at) VALUES (?,?,?,?)")
      .bind(id,tokenData.access_token,user.login,expires).run();
    await env.DB.prepare("INSERT INTO oauth_codes (code,session_id,expires_at) VALUES (?,?,?)")
      .bind(exchangeCode,id,Math.floor(Date.now()/1000)+300).run();
    const returnTo = new URL(safeReturn(cookieValue(request,"memt_return"),env));
    returnTo.searchParams.set("oauth_code",exchangeCode);
    const headers = new Headers({"Location":returnTo.toString()});
    headers.append("Set-Cookie",clearCookie("memt_oauth_state"));
    headers.append("Set-Cookie",clearCookie("memt_return"));
    return new Response(null,{status:302,headers});
  }

  if (url.pathname === "/auth/exchange" && request.method === "POST") {
    const body = await request.json().catch(()=>null);
    const code = String(body?.code || "");
    const row = await env.DB.prepare("SELECT session_id, expires_at FROM oauth_codes WHERE code = ?").bind(code).first();
    if (!row || row.expires_at < Math.floor(Date.now()/1000)) return json({error:"登录授权码无效或已过期"},401,request,env);
    await env.DB.prepare("DELETE FROM oauth_codes WHERE code = ?").bind(code).run();
    const session = await env.DB.prepare("SELECT login FROM sessions WHERE session_id = ?").bind(row.session_id).first();
    if (!session) return json({error:"登录会话不存在"},401,request,env);
    return json({sessionId:row.session_id,login:session.login},200,request,env);
  }

  if (url.pathname === "/auth/logout" && request.method === "POST") {
    const session = await getSession(request,env);
    if (session) await env.DB.prepare("DELETE FROM sessions WHERE session_id = ?").bind(session.session_id).run();
    return json({success:true},200,request,env);
  }

  if (url.pathname === "/api/config") return json({turnstileSiteKey:env.TURNSTILE_SITE_KEY||"",commentsEnabled:!!(env.TURNSTILE_SITE_KEY&&env.TURNSTILE_SECRET_KEY)},200,request,env);
  if (url.pathname === "/api/session") {
    const session = await getSession(request,env);
    return json({authenticated:!!session,login:session?.login||null,isOwner:!!session&&session.login.toLowerCase()===OWNER.toLowerCase()},200,request,env);
  }
  if (url.pathname === "/api/comments/resolve" && request.method === "POST") {
    const session = await requireOwner(request,env);
    if (!session) return json({error:"只有项目所有者可以标记评论状态"},401,request,env);
    const body = await request.json().catch(()=>null);
    const id = String(body?.id || "");
    if (!id) return json({error:"缺少评论 ID"},400,request,env);
    const result = await env.DB.prepare("UPDATE comments SET status = 'resolved' WHERE id = ?").bind(id).run();
    if (!result.meta || result.meta.changes === 0) return json({error:"评论不存在"},404,request,env);
    return json({success:true},200,request,env);
  }
  if (url.pathname === "/api/comments") return handleComments(request,env,url);

  if (url.pathname.startsWith("/api/github/")) {
    const session = await requireOwner(request,env);
    const token = session?.access_token || null;
    const action = url.pathname.replace("/api/github/","");
    if (action === "tree" && request.method === "GET") {
      const tree = await getTree(token);
      return json({files:tree.map(x=>x.path)},200,request,env);
    }
    if (action === "file" && request.method === "GET") {
      const path = url.searchParams.get("path") || "";
      if (!validPath(path)) return json({error:"无效文件路径"},400,request,env);
      const result = await getFile(path,token);
      if (!result.data) return json({error:"文件不存在"},result.response?.status||404,request,env);
      return json({path,content:result.content,sha:result.data.sha},200,request,env);
    }
    if (!session) return json({error:"请先使用仓库所有者 GitHub 账号登录"},401,request,env);

    if (action === "save" && request.method === "POST") {
      const body=await request.json(); if(!validPath(body.path)||typeof body.content!=="string") return json({error:"参数无效"},400,request,env);
      const commit=await writeFile(body.path,body.content,String(body.message||"Update "+body.path).slice(0,120),token);
      return json({commit},200,request,env);
    }
    if (action === "create" && request.method === "POST") {
      const body=await request.json(); if(!validPath(body.path)||typeof body.content!=="string") return json({error:"参数无效"},400,request,env);
      const existing=await getFile(body.path,token); if(existing.data) return json({error:"文件已存在"},409,request,env);
      const commit=await writeFile(body.path,body.content,"Create "+body.path,token);
      return json({commit},201,request,env);
    }
    if (action === "mkdir" && request.method === "POST") {
      const body=await request.json(); const path=String(body.path||"").replace(/\/$/,"");
      if(!validPath(path+"/.gitkeep")) return json({error:"目录路径无效"},400,request,env);
      const commit=await writeFile(path+"/.gitkeep","","Create folder "+path,token);
      return json({commit},201,request,env);
    }
    if (action === "delete" && request.method === "POST") {
      const body=await request.json(); const path=String(body.path||"");
      if(!validPath(path)) return json({error:"路径无效"},400,request,env);
      const tree=await getTree(token);
      const files=tree.filter(x=>x.path===path||x.path.startsWith(path+"/"));
      if(!files.length) return json({error:"路径不存在"},404,request,env);
      if(files.length>40) return json({error:"目录文件超过 40 个，请先分批整理"},413,request,env);
      for(const file of files) await deleteOne(file.path,token);
      return json({deleted:files.length},200,request,env);
    }
    if (action === "move" && request.method === "POST") {
      const body=await request.json(); const from=String(body.from||"").replace(/\/$/,""); const to=String(body.to||"").replace(/\/$/,"");
      if(!validPath(from)||!validPath(to)||to.startsWith(from+"/")) return json({error:"路径无效"},400,request,env);
      const tree=await getTree(token);
      const files=tree.filter(x=>x.path===from||x.path.startsWith(from+"/"));
      if(!files.length) return json({error:"源文件或目录不存在"},404,request,env);
      if(files.length>30) return json({error:"移动目录最多支持 30 个文件，请分批移动"},413,request,env);
      for(const file of files) {
        const suffix=file.path===from?"":file.path.slice(from.length);
        const target=to+suffix;
        const existing=await getFile(target,token);
        if(existing.data) return json({error:"目标路径已存在："+target},409,request,env);
        const source=await getFile(file.path,token);
        if(!source.data) throw new Error("读取源文件失败："+file.path);
        await writeFile(target,source.content,"Move "+file.path+" to "+target,token);
      }
      for(const file of files) await deleteOne(file.path,token);
      return json({moved:files.length},200,request,env);
    }
    return json({error:"未知 GitHub API 路径"},404,request,env);
  }

  return json({error:"Not found"},404,request,env);
}
export default { fetch: handle };
