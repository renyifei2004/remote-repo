(() => {
  "use strict";
  const OWNER = "renyifei2004";
  const REPO = "remote-repo";
  const BRANCH = "main";
  const DEFAULT_FILE = "docs/MemT-Edge_训练数据调研_2.1-2.2_最终版.md";
  const API_BASE = (window.WORKSPACE_CONFIG && window.WORKSPACE_CONFIG.apiBase || "").replace(/\/$/, "");
  const $ = (id) => document.getElementById(id);
  const state = { path: DEFAULT_FILE, content: "", tree: [], isOwner: false, user: null, comments: [], target: {type:"document", text:"", heading:""}, turnstileWidget: null, turnstileToken: "", editor: null, previewVisible: true, localMode: !API_BASE };

  function toast(message) {
    const el = $("toast"); el.textContent = message; el.classList.add("show");
    clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove("show"), 2800);
  }
  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  }
  async function api(path, options={}) {
    if (!API_BASE) throw new Error("后端尚未配置");
    const session = sessionStorage.getItem("workspace_session") || "";
    const response = await fetch(API_BASE + path, {...options, headers:{"Content-Type":"application/json", ...(session ? {"Authorization":"Bearer "+session} : {}), ...(options.headers||{})}});
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || ("请求失败：" + response.status));
    return data;
  }
  function rawUrl(path) {
    return "https://raw.githubusercontent.com/" + OWNER + "/" + REPO + "/" + BRANCH + "/" + path.split("/").map(encodeURIComponent).join("/");
  }
  async function loadTree() {
    $("fileTree").innerHTML = '<div class="loading-line">正在读取 GitHub 文件…</div>';
    try {
      let files;
      if (API_BASE) {
        const data = await api("/api/github/tree");
        files = data.files || [];
      } else {
        const response = await fetch("https://api.github.com/repos/" + OWNER + "/" + REPO + "/git/trees/" + BRANCH + "?recursive=1");
        if (!response.ok) throw new Error("GitHub 文件列表读取失败");
        const data = await response.json();
        files = (data.tree || []).filter(x => x.type === "blob" && x.path.startsWith("docs/") && !x.path.endsWith(".nojekyll")).map(x => x.path);
      }
      state.tree = files.filter(x => !x.endsWith(".html") && !x.endsWith(".css") && !x.endsWith(".js"));
      renderTree();
    } catch (error) {
      $("fileTree").innerHTML = '<div class="tree-empty">' + escapeHtml(error.message) + '</div>';
    }
  }
  function buildTree(paths) {
    const root = {};
    for (const path of paths) {
      const parts = path.split("/").slice(1);
      let node = root;
      parts.forEach((part, i) => {
        node[part] = node[part] || {};
        if (i < parts.length - 1) node[part].__dir = "docs/" + parts.slice(0,i+1).join("/");
        if (i === parts.length - 1) node[part].__path = path;
        node = node[part];
      });
    }
    return root;
  }
  function renderTree() {
    const query = $("fileSearch").value.trim().toLowerCase();
    const filtered = state.tree.filter(path => path.toLowerCase().includes(query));
    const tree = buildTree(filtered);
    function renderNode(node, depth=0) {
      return Object.keys(node).filter(k => k !== "__path" && k !== "__dir").sort((a,b) => {
        const af = !!node[a].__path, bf = !!node[b].__path;
        return af === bf ? a.localeCompare(b) : af ? 1 : -1;
      }).map(name => {
        const child = node[name], path = child.__path;
        if (path) return path.endsWith(".gitkeep") ? "" : '<button class="tree-file ' + (path === state.path ? 'active' : '') + '" data-path="' + escapeHtml(path) + '"><span class="tree-icon">▤</span><span>' + escapeHtml(name) + '</span></button>';
        return '<details class="tree-folder" open data-dir="' + escapeHtml(child.__dir || "") + '"><summary><span class="tree-icon">▸</span>' + escapeHtml(name) + '</summary><div class="tree-children">' + renderNode(child, depth+1) + '</div></details>';
      }).join("");
    }
    $("fileTree").innerHTML = renderNode(tree) || '<div class="tree-empty">没有匹配的文件</div>';
    $("fileTree").querySelectorAll("[data-path]").forEach(btn => btn.addEventListener("click", () => openFile(btn.dataset.path)));
  }
  async function openFile(path) {
    if (state.editor && state.editor.value !== state.content && !confirm("当前文档有未保存修改，确定切换文件吗？")) return;
    try {
      let content;
      if (API_BASE && state.isOwner) {
        const data = await api("/api/github/file?path=" + encodeURIComponent(path));
        content = data.content;
      } else {
        const response = await fetch(rawUrl(path) + "?v=" + Date.now());
        if (!response.ok) throw new Error("文件读取失败");
        content = await response.text();
      }
      state.path = path; state.content = content;
      state.editor.value = content;
      $("documentTitle").textContent = path.split("/").pop().replace(/\.md$/i,"");
      $("currentPathLabel").textContent = path;
      $("documentMeta").textContent = state.isOwner ? "GitHub 仓库 · 可编辑" : "GitHub 公开版本 · 本地可编辑草稿";
      $("saveState").textContent = "已加载 GitHub 版本";
      renderTree(); renderPreview(); await loadComments();
      const draft = localStorage.getItem("draft:" + path);
      if (draft !== null && draft !== content && confirm("发现本机未保存草稿，是否恢复？")) {
        state.editor.value = draft; renderPreview(); $("saveState").textContent = "已恢复本机草稿";
      }
    } catch (error) { toast(error.message); }
  }
  function renderPreview() {
    const text = state.editor.value;
    $("wordCount").textContent = text.length.toLocaleString() + " 字符";
    const html = window.DOMPurify ? DOMPurify.sanitize(marked.parse(text, {gfm:true,breaks:false})) : marked.parse(text, {gfm:true});
    $("markdownPreview").innerHTML = html;
    $("markdownPreview").querySelectorAll("table").forEach(table => {
      if (table.parentElement.classList.contains("table-wrap")) return;
      const wrap = document.createElement("div"); wrap.className = "table-wrap";
      table.parentNode.insertBefore(wrap, table); wrap.appendChild(table);
    });
    $("markdownPreview").querySelectorAll("h1,h2,h3,h4").forEach((heading, index) => {
      const title = heading.textContent.trim();
      const btn = document.createElement("button"); btn.className = "heading-comment"; btn.type = "button"; btn.textContent = "评论本节";
      btn.addEventListener("click", () => setTarget("section", "", title));
      heading.appendChild(btn);
    });
  }
  async function loadSession() {
    if (API_BASE) {
      const params = new URLSearchParams(location.search);
      const oauthCode = params.get("oauth_code");
      if (oauthCode) {
        try {
          const response = await fetch(API_BASE + "/auth/exchange", {
            method:"POST",
            headers:{"Content-Type":"application/json"},
            body:JSON.stringify({code:oauthCode})
          });
          const exchanged = await response.json();
          if (!response.ok) throw new Error(exchanged.error || "GitHub 登录交换失败");
          sessionStorage.setItem("workspace_session",exchanged.sessionId);
          params.delete("oauth_code");
          const query = params.toString();
          history.replaceState({}, "", location.pathname + (query ? "?"+query : "") + location.hash);
        } catch (e) { toast(e.message); }
      }
    }
    if (!API_BASE) {
      $("connectionStatus").textContent = "本地草稿模式";
      $("connectionStatus").className = "status-pill status-readonly";
      $("loginBtn").textContent = "后端未配置";
      $("loginBtn").disabled = true;
      $("filePermissionNote").textContent = "文件修改需配置后端";
      $("commentMode").textContent = "评论服务尚未配置：当前评论仅保存在本机草稿中，老师看不到。";
      return;
    }
    try {
      const data = await api("/api/session");
      state.isOwner = !!data.isOwner; state.user = data.login || null;
      $("connectionStatus").textContent = state.isOwner ? "GitHub 已授权" : "公开只读";
      $("connectionStatus").className = "status-pill " + (state.isOwner ? "status-connected" : "status-readonly");
      $("loginBtn").textContent = state.isOwner ? ("@" + state.user + " · 退出") : "GitHub 登录";
      $("filePermissionNote").textContent = state.isOwner ? "可管理 docs 文件" : "公开只读浏览";
      $("commentMode").textContent = "免登录评论已连接。老师无需 GitHub 账号。";
      $("commentMode").classList.add("live");
      $("loginBtn").disabled = false;
    } catch (error) {
      $("connectionStatus").textContent = "后端连接失败";
      $("connectionStatus").className = "status-pill status-offline";
      $("commentMode").textContent = "评论后端连接失败：" + error.message;
    }
  }
  function setTarget(type, text="", heading="") {
    state.target = {type, text, heading};
    const labels = {document:"整篇文档", section:"章节：" + heading, selection:"选中文字：" + text.slice(0,48) + (text.length>48?"…":"")};
    $("commentTargetLabel").textContent = labels[type] || "整篇文档";
    $("commentBody").focus();
  }
  function localCommentKey() { return "local-comments:" + state.path; }
  async function loadComments() {
    try {
      if (API_BASE) {
        const data = await api("/api/comments?path=" + encodeURIComponent(state.path));
        state.comments = data.comments || [];
      } else {
        state.comments = JSON.parse(localStorage.getItem(localCommentKey()) || "[]");
      }
    } catch (error) {
      state.comments = JSON.parse(localStorage.getItem(localCommentKey()) || "[]");
      $("commentMode").textContent = "共享评论暂不可用；显示本机草稿评论。";
      $("commentMode").classList.remove("live");
    }
    renderComments();
  }
  function renderComments() {
    $("commentCount").textContent = state.comments.filter(c => !c.parent_id && !c.parentId).length;
    if (!state.comments.length) { $("commentsList").innerHTML = '<div class="empty-state">暂时没有评论</div>'; return; }
    const children = state.comments.filter(c => c.parent_id || c.parentId);
    const roots = state.comments.filter(c => !(c.parent_id || c.parentId));
    $("commentsList").innerHTML = roots.map(c => {
      const replies = children.filter(r => (r.parent_id || r.parentId) === c.id).map(r => commentCard(r,true)).join("");
      return commentCard(c,false) + replies;
    }).join("");
    $("commentsList").querySelectorAll("[data-reply]").forEach(btn => btn.addEventListener("click", () => replyTo(btn.dataset.reply)));
    $("commentsList").querySelectorAll("[data-resolve]").forEach(btn => btn.addEventListener("click", () => resolveComment(btn.dataset.resolve)));
  }
  function commentCard(c, reply) {
    const anchor = c.anchor_type === "selection" ? "选中文字：" + (c.anchor_text || "") : c.anchor_type === "section" ? "章节：" + (c.heading || "") : "整篇文档";
    return '<div class="comment-card ' + (reply ? "reply " : "") + (c.status==="resolved" ? "resolved" : "") + '"><div class="comment-card-head"><span class="comment-author">' + escapeHtml(c.author_name || c.authorName || "访客") + '</span><span class="comment-date">' + escapeHtml((c.created_at || c.createdAt || "").slice(0,16).replace("T"," ")) + '</span></div><div class="comment-anchor">' + escapeHtml(anchor) + '</div><div class="comment-body">' + escapeHtml(c.body) + '</div><div class="comment-actions">' + (!reply ? '<button class="text-button" data-reply="' + escapeHtml(c.id) + '">回复</button>' : '') + (state.isOwner && !reply && c.status!=="resolved" ? '<button class="text-button" data-resolve="' + escapeHtml(c.id) + '">标记已解决</button>' : '') + (c.status==="resolved" ? '<span class="text-button">已解决</span>' : '') + '</div></div>';
  }
  async function turnstileToken() {
    if (!API_BASE) return "";
    if (!window.turnstile) return "";
    try { return window.turnstile.getResponse(state.turnstileWidget) || ""; } catch { return ""; }
  }
  async function initTurnstile() {
    if (!API_BASE) return;
    try {
      const cfg = await api("/api/config");
      if (!cfg.turnstileSiteKey) { $("commentMode").textContent = "评论 API 已连接，但尚未配置 Turnstile 防垃圾验证。"; return; }
      const script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true; script.defer = true;
      script.onload = () => {
        state.turnstileWidget = turnstile.render("#turnstileBox", {
          sitekey: cfg.turnstileSiteKey,
          callback: token => { state.turnstileToken = token; },
          "expired-callback": () => { state.turnstileToken = ""; }
        });
      };
      document.head.appendChild(script);
    } catch (error) { console.warn("Turnstile init:", error); }
  }
  async function submitComment(body, parentId=null) {
    const authorName = $("commentAuthor").value.trim();
    if (!authorName || !body.trim()) throw new Error("请填写称呼和评论内容");
    const payload = {path:state.path, anchorType:state.target.type, anchorText:state.target.text, heading:state.target.heading, body:body.trim(), authorName, parentId, turnstileToken:await turnstileToken()};
    if (API_BASE) {
      const data = await api("/api/comments", {method:"POST",body:JSON.stringify(payload)});
      state.comments.push(data.comment); renderComments();
      if (window.turnstile && state.turnstileWidget) turnstile.reset(state.turnstileWidget);
      state.turnstileToken=""; toast("评论已提交，所有访问者都可以看到");
    } else {
      const item = {id:"local-" + Date.now(), doc_path:state.path, anchor_type:payload.anchorType, anchor_text:payload.anchorText, heading:payload.heading, body:payload.body, author_name:authorName, parent_id:parentId, status:"open", created_at:new Date().toISOString()};
      state.comments.push(item); localStorage.setItem(localCommentKey(), JSON.stringify(state.comments)); renderComments(); toast("已保存到本机草稿，尚未共享");
    }
  }
  async function replyTo(id) {
    const body = prompt("回复内容："); if (!body) return;
    const parent = state.comments.find(c => c.id === id);
    if (parent) setTarget(parent.anchor_type || "document", parent.anchor_text || "", parent.heading || "");
    try { await submitComment(body,id); } catch (e) { toast(e.message); }
  }
  async function resolveComment(id) {
    try {
      await api("/api/comments/resolve", {method:"POST",body:JSON.stringify({id})});
      await loadComments(); toast("已标记为解决");
    } catch (e) { toast(e.message); }
  }
  function requireOwner() {
    if (!API_BASE) { toast("需要先配置安全后端，才能写入 GitHub 仓库"); return false; }
    if (!state.isOwner) { toast("请先使用仓库所有者 GitHub 账号登录"); return false; }
    return true;
  }
  async function saveCurrent() {
    const content = state.editor.value;
    if (!state.isOwner || !API_BASE) {
      localStorage.setItem("draft:" + state.path, content);
      $("saveState").textContent = "本机草稿已保存";
      toast("已保存到当前浏览器；尚未提交到 GitHub");
      return;
    }
    try {
      $("saveState").textContent = "正在提交…";
      const data = await api("/api/github/save", {method:"POST",body:JSON.stringify({path:state.path,content,message:"Update " + state.path})});
      state.content = content; localStorage.removeItem("draft:" + state.path);
      $("saveState").textContent = "已提交 GitHub · " + (data.commit || "").slice(0,7);
      toast("文档已保存到 GitHub");
    } catch (error) { $("saveState").textContent = "保存失败"; toast(error.message); }
  }
  function downloadCurrent() {
    const blob = new Blob([state.editor.value], {type:"text/markdown;charset=utf-8"});
    const url = URL.createObjectURL(blob); const a = document.createElement("a");
    a.href=url; a.download=state.path.split("/").pop(); a.click(); URL.revokeObjectURL(url);
  }
  function showFileDialog(title,label,hint,placeholder,callback) {
    $("fileDialogTitle").textContent=title; $("fileDialogLabel").textContent=label; $("fileDialogHint").textContent=hint; $("fileDialogInput").value=""; $("fileDialogInput").placeholder=placeholder;
    $("fileDialog").showModal();
    $("fileDialogForm").onsubmit = async (event) => {
      event.preventDefault(); const value=$("fileDialogInput").value.trim(); if (!value) return;
      $("fileDialog").close(); await callback(value);
    };
  }
  async function createFile() {
    if (!requireOwner()) return;
    showFileDialog("新建 Markdown 文件","文件路径","相对于 docs/，例如 notes/new-note.md","notes/new-note.md",async value=>{
      const path="docs/"+value.replace(/^\/+|\.\./g,"");
      try { await api("/api/github/create",{method:"POST",body:JSON.stringify({path,content:"# 新文档\n\n"})}); await loadTree(); await openFile(path); toast("文件已创建"); } catch(e){toast(e.message);}
    });
  }
  async function uploadMarkdown(file) {
    if (!requireOwner()) return;
    const content = await file.text();
    showFileDialog("上传文件","保存路径（相对于 docs/）","仅支持文本 / Markdown 文件",file.name,async value=>{
      const path="docs/"+value.replace(/^\/+|\.\./g,"");
      try { await api("/api/github/create",{method:"POST",body:JSON.stringify({path,content})}); await loadTree(); await openFile(path); toast("文件已上传"); } catch(e){toast(e.message);}
    });
  }
  async function createFolder() {
    if (!requireOwner()) return;
    showFileDialog("新建文件夹","文件夹路径","相对于 docs/，例如 papers/latent-memory","papers/latent-memory",async value=>{
      const path="docs/"+value.replace(/^\/+|\.\./g,"");
      try { await api("/api/github/mkdir",{method:"POST",body:JSON.stringify({path})}); await loadTree(); toast("文件夹已创建"); } catch(e){toast(e.message);}
    });
  }
  async function renamePath(old) {
    if (!requireOwner()) return;
    showFileDialog("移动 / 重命名","新路径（相对于 docs/）","文件和文件夹均可移动；例如 notes/new-name.md",old.replace(/^docs\//,""),async value=>{
      const target="docs/"+value.replace(/^\/+|\.\./g,"");
      try {
        await api("/api/github/move",{method:"POST",body:JSON.stringify({from:old,to:target})});
        if (state.path===old || state.path.startsWith(old+"/")) state.path=target+state.path.slice(old.length);
        await loadTree();
        if (state.path.startsWith("docs/") && !state.path.endsWith(".gitkeep")) await openFile(state.path);
        toast("已移动 / 重命名");
      } catch(e){toast(e.message);}
    });
  }
  async function renameCurrent() { return renamePath(state.path); }
  async function deletePath(path) {
    if (!requireOwner()) return;
    if (!confirm("确定删除 " + path + " 吗？如果是文件夹，会删除其中的文件。")) return;
    try {
      await api("/api/github/delete",{method:"POST",body:JSON.stringify({path})});
      if (state.path===path || state.path.startsWith(path+"/")) { state.path=DEFAULT_FILE; await openFile(DEFAULT_FILE); }
      await loadTree(); toast("已删除");
    } catch(e){toast(e.message);}
  }
  async function deleteCurrent() { return deletePath(state.path); }
  function attachFileContextActions() {
    $("documentTitle").title="右键或点击标题管理当前文件";
    $("documentTitle").addEventListener("contextmenu", event => {
      event.preventDefault();
      if (!state.isOwner) return;
      const choice=prompt("输入操作：rename 或 delete");
      if (choice==="rename") renameCurrent(); else if (choice==="delete") deleteCurrent();
    });
  }
  function bindEvents() {
    $("markdownEditor").addEventListener("input", () => {
      renderPreview(); $("saveState").textContent="有未保存修改";
      localStorage.setItem("draft:" + state.path, $("markdownEditor").value);
    });
    $("saveBtn").addEventListener("click", saveCurrent);
    $("downloadBtn").addEventListener("click", downloadCurrent);
    $("refreshTreeBtn").addEventListener("click", loadTree);
    $("fileSearch").addEventListener("input", renderTree);
    $("newFileBtn").addEventListener("click", createFile);
    $("newFolderBtn").addEventListener("click", createFolder);
    $("renameFileBtn").addEventListener("click", renameCurrent);
    $("deleteFileBtn").addEventListener("click", deleteCurrent);
    $("uploadBtn").addEventListener("click", () => $("uploadInput").click());
    $("uploadInput").addEventListener("change", async event => {
      const file=event.target.files?.[0];
      if(file) await uploadMarkdown(file);
      event.target.value="";
    });
    $("loginBtn").addEventListener("click", () => {
      if (!API_BASE) return;
      if (state.isOwner) {
        api("/auth/logout",{method:"POST"}).finally(()=>{
          sessionStorage.removeItem("workspace_session"); state.isOwner=false; state.user=null; loadSession();
        });
      } else location.href=API_BASE+"/auth/github?returnTo="+encodeURIComponent(location.href);
    });
    $("commentSelectionBtn").addEventListener("click", () => {
      const selected=$("markdownEditor").value.slice($("markdownEditor").selectionStart,$("markdownEditor").selectionEnd).trim() || (window.getSelection()?.toString().trim() || "");
      if (!selected) { toast("请先在编辑器或预览中选中一段文字"); return; }
      setTarget("selection",selected,"");
    });
    $("commentDocumentBtn").addEventListener("click", () => setTarget("document","",""));
    $("clearTargetBtn").addEventListener("click", () => setTarget("document","",""));
    $("commentForm").addEventListener("submit", async event => {
      event.preventDefault();
      try { await submitComment($("commentBody").value); $("commentBody").value=""; setTarget("document","",""); if (window.turnstile && state.turnstileWidget) turnstile.reset(state.turnstileWidget); }
      catch(error){toast(error.message);}
    });
    $("togglePreviewBtn").addEventListener("click", () => {
      state.previewVisible=!state.previewVisible; $("previewPane").style.display=state.previewVisible?"flex":"none";
      $("editorGrid").style.gridTemplateColumns=state.previewVisible?"minmax(0,1fr) minmax(0,1fr)":"1fr";
      $("togglePreviewBtn").textContent=state.previewVisible?"隐藏预览":"显示预览";
    });
    $("fileTree").addEventListener("contextmenu", event => {
      const file=event.target.closest("[data-path]");
      const folder=event.target.closest("[data-dir]");
      const path=file?.dataset.path || folder?.dataset.dir;
      if (!path || !state.isOwner) return;
      event.preventDefault();
      const action=prompt("对 "+path+" 操作：输入 rename 或 delete");
      if (action==="rename") renamePath(path);
      if (action==="delete") deletePath(path);
    });
  }
  async function init() {
    bindEvents();
    if (!window.marked || !window.DOMPurify) { toast("Markdown 渲染组件加载失败，请刷新页面"); }
    state.editor=$("markdownEditor");
    await loadSession();
    await loadTree();
    await openFile(DEFAULT_FILE);
    await initTurnstile();
    attachFileContextActions();
  }
  document.addEventListener("DOMContentLoaded", init);
})();