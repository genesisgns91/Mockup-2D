'use strict';
/* Publicação direta no repositório do GitHub (API oficial), num único commit.
   O token fica só neste navegador (nunca vai para o código do site). */
const GH = (() => {
  const C = () => window.ADMIN_CONFIG.github, K = 'almatie-admin-gh-token';
  const token = () => localStorage.getItem(K) || sessionStorage.getItem(K) || '';
  function setToken(t, lembrar) { localStorage.removeItem(K); sessionStorage.removeItem(K); if (t) (lembrar ? localStorage : sessionStorage).setItem(K, t); }

  async function api(path, opt = {}, tk = token()) {
    const { owner, repo } = C();
    const r = await fetch(`https://api.github.com/repos/${owner}/${repo}${path}`, {
      ...opt, cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + tk, 'X-GitHub-Api-Version': '2022-11-28', ...(opt.body ? { 'Content-Type': 'application/json' } : {}) },
    });
    const txt = await r.text(); let d = null; try { d = txt ? JSON.parse(txt) : null; } catch (e) { d = { message: txt }; }
    if (!r.ok) {
      const msg = r.status === 401 ? 'Token inválido ou vencido.' : r.status === 403 ? 'O token não tem permissão de escrita neste repositório (Contents: Read and write).' : r.status === 404 ? 'Repositório não encontrado ou o token não dá acesso a ele.' : (d && d.message) || ('HTTP ' + r.status);
      const e = new Error(msg); e.status = r.status; throw e;
    }
    return d;
  }
  /* confere o token: precisa enxergar o repositório e poder gravar nele */
  async function testar(tk) {
    const d = await api('', {}, tk);
    if (!d.permissions || !d.permissions.push) throw new Error('O token abre o repositório, mas não pode gravar nele. Dê a permissão "Contents: Read and write".');
    return d.full_name;
  }
  const b64 = (data) => new Promise((ok, ko) => {
    const blob = data instanceof Blob ? data : new Blob([data]);
    const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(',')[1] || ''); fr.onerror = () => ko(fr.error); fr.readAsDataURL(blob);
  });

  /* files: [{name, data}]  apagar: ['caminho', …] */
  async function publicar(files, apagar, msg, prog = () => {}) {
    const { branch } = C();
    for (let tentativa = 0; tentativa < 2; tentativa++) {
      prog('Lendo o estado atual do repositório…', .02);
      const ref = await api(`/git/ref/heads/${branch}`), base = ref.object.sha, com = await api(`/git/commits/${base}`);
      // envia os arquivos (4 por vez)
      const tree = []; let feitos = 0;
      const fila = files.slice();
      const worker = async () => {
        while (fila.length) {
          const f = fila.shift(), blob = await api('/git/blobs', { method: 'POST', body: JSON.stringify({ content: await b64(f.data), encoding: 'base64' }) });
          tree.push({ path: f.name, mode: '100644', type: 'blob', sha: blob.sha });
          feitos++; prog(`Enviando arquivos… ${feitos}/${files.length}`, .05 + .8 * feitos / files.length);
        }
      };
      await Promise.all([worker(), worker(), worker(), worker()]);
      // arquivos a apagar: só os que existem de fato (apagar algo inexistente faz o GitHub recusar o commit)
      if (apagar.length) {
        prog('Conferindo arquivos a apagar…', .87);
        const t = await api(`/git/trees/${com.tree.sha}?recursive=1`), existe = new Set(t.tree.map((x) => x.path));
        for (const p of apagar) if (existe.has(p)) tree.push({ path: p, mode: '100644', type: 'blob', sha: null });
      }
      prog('Criando o commit…', .9);
      const nt = await api('/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: com.tree.sha, tree }) });
      const nc = await api('/git/commits', { method: 'POST', body: JSON.stringify({ message: msg, tree: nt.sha, parents: [base] }) });
      try {
        await api(`/git/refs/heads/${branch}`, { method: 'PATCH', body: JSON.stringify({ sha: nc.sha }) });
        prog('Publicado ✓', 1);
        return nc;
      } catch (e) {
        if (tentativa === 0 && (e.status === 422 || e.status === 409)) continue;   // alguém publicou no meio: refaz sobre a versão nova
        throw e;
      }
    }
  }
  return { token, setToken, testar, publicar, repoUrl: () => `https://github.com/${C().owner}/${C().repo}` };
})();
