var firebaseConfig = {
  apiKey: "AIzaSyAjcs-WFT-goacyXrakgsTcVk79RCMlXmY",
  authDomain: "gestaoobras-adc.firebaseapp.com",
  projectId: "gestaoobras-adc",
  storageBucket: "gestaoobras-adc.firebasestorage.app",
  messagingSenderId: "542190420475",
  appId: "1:542190420475:web:2f23b87ed81b8bacb40b5e"
};
firebase.initializeApp(firebaseConfig);
var db = firebase.firestore();

var usuariosApp     = [];
var usuarioAtual    = null;
var custos          = [];
var clientes        = [];
var tabelaMateriais = [];
var funcionarios    = [];
var lancamentos     = [];
var obras           = [];
var materiais       = [];
var maoDeObra       = [];
var diario          = [];
var registros       = [];
var reunioes        = [];
var orcamentos      = [];
var configSocios    = {nomeSocio1:"",nomeSocio2:"",proLabore1:2000,proLabore2:2000,percLucro1:50};
var paginaAnterior  = null;

function salvar(chave, dados) {
  window[chave] = dados;
  db.collection("dados").doc(chave)
    .set({ lista: JSON.parse(JSON.stringify(dados)) })
    .catch(function(e){ console.error("Erro ao salvar "+chave+":", e); });
}

// Comprime foto base64 para max largura/altura e qualidade JPEG
function comprimirFoto(base64, maxW, maxH, quality, callback) {
  var img = new Image();
  img.onload = function() {
    var ratio = Math.min(maxW / img.width, maxH / img.height, 1);
    var canvas = document.createElement('canvas');
    canvas.width  = Math.round(img.width  * ratio);
    canvas.height = Math.round(img.height * ratio);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    callback(canvas.toDataURL('image/jpeg', quality));
  };
  img.onerror = function() { callback(base64); }; // fallback sem compressão
  img.src = base64;
}

// Salva uma entrada do diário como documento individual no Firestore
// Chave única: data + orc — evita conflito de gravação entre usuários
function salvarEntradaDiario(reg) {
  var key = (reg.data + "__" + reg.orc).replace(/[^a-zA-Z0-9_-]/g, "_");
  return db.collection("diario_entries").doc(key).set(reg)
    .catch(function(e) {
      console.error("Erro ao salvar entrada diário:", e);
      alert("Erro ao salvar. Verifique a conexão e tente novamente.");
    });
}

var _listenerDiarioAtivo = false;

// Listener em tempo real: qualquer alteração no Firestore atualiza o array local
function iniciarListenersDiario() {
  if (_listenerDiarioAtivo) return;
  _listenerDiarioAtivo = true;

  db.collection("diario_entries").onSnapshot(function(snap) {
    diario = [];
    snap.forEach(function(doc) { diario.push(doc.data()); });
    try { renderDiarioHoje(); } catch(e) {}
  }, function(err) { console.error("Listener diário:", err); });

  db.collection("dados").doc("registros").onSnapshot(function(doc) {
    if (doc.exists && doc.data().lista) {
      registros = doc.data().lista;
      try { renderRegistros(); } catch(e) {}
    }
  }, function(err) { console.error("Listener registros:", err); });
}

function carregarTodosDados(callback) {
  var chaves = ["custos","clientes","tabelaMateriais","funcionarios","obras","usuariosApp","lancamentos","diario","registros","reunioes","orcamentos","configSocios"];
  var total = chaves.length, concluidos = 0;
  chaves.forEach(function(chave){
    db.collection("dados").doc(chave).get()
      .then(function(doc){
        if(doc.exists && doc.data().lista) window[chave] = doc.data().lista;
        concluidos++;
        if(concluidos === total) callback();
      })
      .catch(function(){
        concluidos++;
        if(concluidos === total) callback();
      });
  });
}

function criarUsuarioMasterSeNaoExistir() {
  db.collection("dados").doc("usuariosApp").get().then(function(doc) {
    var lista = (doc.exists && doc.data().lista) ? doc.data().lista : [];
    var masterExiste = lista.find(function(u){ return u.perfil === "master"; });
    if (!masterExiste) {
      lista.push({ usuario:"adc", senha:"242723", perfil:"master", nome:"A.D.C" });
      db.collection("dados").doc("usuariosApp").set({ lista: lista });
    }
  });
}

function fazerLogin() {
  var u = document.getElementById("inputUsuario").value.trim();
  var s = document.getElementById("inputSenha").value.trim();
  document.getElementById("erroLogin").style.display = "none";
  db.collection("dados").doc("usuariosApp").get().then(function(doc) {
    var lista = (doc.exists && doc.data().lista) ? doc.data().lista : [];
    if (!lista.length) {
      lista.push({ usuario:"adc", senha:"242723", perfil:"master", nome:"A.D.C" });
      db.collection("dados").doc("usuariosApp").set({ lista: lista });
    }
    var encontrado = lista.find(function(x){ return x.usuario===u && x.senha===s; });
    if (!encontrado) {
      document.getElementById("erroLogin").style.display = "block";
      return;
    }
    usuarioAtual = encontrado;
    usuariosApp  = lista;
    carregarTodosDados(function() {
      // ====== PERFIL FUNCIONÁRIO ======
      // Normaliza o perfil: aceita variações antigas ("rh", "operador") e
      // qualquer perfil desconhecido cai aqui como funcionário (segurança).
      var p = (usuarioAtual.perfil||"").toString().trim().toLowerCase();
      if (["master","dono","financeiro","marketing"].indexOf(p) === -1) {
        usuarioAtual.perfil = "funcionario";
        p = "funcionario";
      } else {
        usuarioAtual.perfil = p;
      }
      if (p === "funcionario") {
        document.getElementById("telaLogin").style.display = "none";
        var bu = document.getElementById("barraUsuario"); if(bu) bu.style.display = "none";
        var mp = document.getElementById("menuPrincipal"); if(mp) mp.style.display = "none";
        var mg = document.getElementById("menuGestao"); if(mg) mg.style.display = "none";
        var mf = document.getElementById("menuFinanceiro"); if(mf) mf.style.display = "none";
        var ad = document.getElementById("aba-dashboard"); if(ad) ad.style.display = "none";
        var ah = document.getElementById("appHeader"); if(ah) ah.style.display = "none";
        var bn = document.getElementById("bottomNav"); if(bn) bn.style.display = "none";
        document.querySelectorAll('.pagina').forEach(function(pg){ pg.classList.remove('ativa'); });

        iniciarListenersDiario();
        renderHomeFuncionario();
        return; // Para aqui — não executa o login normal
      }
      // ====== FIM FUNCIONÁRIO ======

      // ====== PERFIL MARKETING ======
      if (p === "marketing") {
        document.getElementById("telaLogin").style.display = "none";
        var bu = document.getElementById("barraUsuario"); if(bu) bu.style.display = "none";
        var mp = document.getElementById("menuPrincipal"); if(mp) mp.style.display = "none";
        var mg = document.getElementById("menuGestao"); if(mg) mg.style.display = "none";
        var mf = document.getElementById("menuFinanceiro"); if(mf) mf.style.display = "none";
        var ad = document.getElementById("aba-dashboard"); if(ad) ad.style.display = "none";
        var ah = document.getElementById("appHeader"); if(ah) ah.style.display = "none";
        var bn = document.getElementById("bottomNav"); if(bn) bn.style.display = "none";
        document.querySelectorAll('.pagina').forEach(function(pg){ pg.classList.remove('ativa'); });

        renderHomeMarketing();
        return; // Para aqui — não executa o login normal
      }
      // ====== FIM MARKETING ======

      // Login normal para outros perfis
      document.getElementById("telaLogin").style.display = "none";
      document.getElementById("appHeader").style.display = "block";
      document.getElementById("bottomNav").style.display = "flex";
      document.getElementById("nomeUsuarioLogado").textContent = usuarioAtual.nome+" ("+usuarioAtual.perfil+")";
      
      // Atualizar avatar (foto se existir, senão iniciais)
      aplicarAvatar("avatarInicial", usuarioAtual);
      aplicarAvatar("avatarPerfil", usuarioAtual);
      document.getElementById("nomePerfil").textContent = usuarioAtual.nome;
      
      var btnGerenciar = document.getElementById("btnGerenciarUsuariosWrapper");
      var btnGerenciarHeader = document.getElementById("btnGerenciarUsuarios");
      if (btnGerenciar && usuarioAtual.perfil === "master") {
        btnGerenciar.style.display = "block";
      }
      if (btnGerenciarHeader && usuarioAtual.perfil === "master") {
        btnGerenciarHeader.style.display = "block";
      }
      
      // Mostrar página inicial e renderizar o dashboard com os dados carregados
      document.querySelectorAll('.pagina').forEach(p => p.classList.remove('ativa'));
      document.getElementById('pag-inicio').classList.add('ativa');
      document.getElementById('nav-inicio').classList.add('ativo');
      document.getElementById('conteudo').style.display = 'none';
      iniciarListenersDiario();
      try { atualizarDashboard(); } catch(e) { console.error("Erro dashboard:", e); }
    });
  }).catch(function(e) {
    console.error("Erro login:", e);
    document.getElementById("erroLogin").style.display = "block";
  });
}

function renderHomeFuncionario() {
  var conteudo = document.getElementById("conteudo");
  if (!conteudo) return;
  conteudo.style.display = "block";
  conteudo.innerHTML =
    '<div style="background:linear-gradient(135deg,#1a73e8,#1557b0);padding:20px 16px 16px;display:flex;justify-content:space-between;align-items:center;gap:12px">'
    +'<div style="display:flex;align-items:center;gap:12px;min-width:0">'
    +avatarHTML(usuarioAtual, 48)
    +'<div style="min-width:0">'
    +'<p style="color:rgba(255,255,255,0.75);font-size:0.8rem;margin:0">Bem-vindo</p>'
    +'<h2 style="color:white;margin:4px 0 0;font-size:1.1rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+(usuarioAtual.nome||"")+'</h2>'
    +'</div></div>'
    +'<button onclick="fazerLogout()" style="background:rgba(255,255,255,0.2);color:white;border:none;border-radius:10px;padding:8px 12px;font-size:0.8rem;cursor:pointer;flex-shrink:0">Sair</button>'
    +'</div>'
    +'<div style="padding:20px 16px;display:grid;grid-template-columns:1fr 1fr;gap:14px">'
    +'<div onclick="abrirDiarioFuncionario()" style="background:white;border-radius:16px;padding:22px 12px;text-align:center;box-shadow:0 2px 10px rgba(0,0,0,0.08);cursor:pointer">'
    +'<div style="font-size:2rem">📓</div>'
    +'<div style="font-weight:700;margin-top:8px;color:#1F2937;font-size:0.95rem">Diário</div>'
    +'<div style="font-size:0.72rem;color:#9CA3AF;margin-top:4px">Registre atividades</div>'
    +'</div>'
    +'<div onclick="abrirPontoFuncionario()" style="background:white;border-radius:16px;padding:22px 12px;text-align:center;box-shadow:0 2px 10px rgba(0,0,0,0.08);cursor:pointer">'
    +'<div style="font-size:2rem">⏱️</div>'
    +'<div style="font-weight:700;margin-top:8px;color:#1F2937;font-size:0.95rem">Ponto</div>'
    +'<div style="font-size:0.72rem;color:#9CA3AF;margin-top:4px">Bater ponto</div>'
    +'</div>'
    +'</div>'
    +'<div id="painelFuncionario" style="padding:0 16px 24px"></div>';
}

function abrirDiarioFuncionario() {
  var painel = document.getElementById("painelFuncionario");
  if (!painel) return;
  painel.innerHTML =
    '<div style="margin:6px 0 12px"><button onclick="renderHomeFuncionario()" style="background:#F3F4F6;color:#374151;border:none;border-radius:10px;padding:8px 14px;font-size:0.8rem;font-weight:700;cursor:pointer">← Voltar</button></div>'
    +'<div id="conteudo-interno-func"></div>';
  // Reusa telaDiario, mas dentro do painel do funcionário
  document.getElementById("conteudo-interno-func").innerHTML = telaDiario();
  window.scrollTo(0,0);
}

function abrirPontoFuncionario() {
  var painel = document.getElementById("painelFuncionario");
  if (!painel) return;
  painel.innerHTML =
    '<div style="margin:6px 0 12px"><button onclick="renderHomeFuncionario()" style="background:#F3F4F6;color:#374151;border:none;border-radius:10px;padding:8px 14px;font-size:0.8rem;font-weight:700;cursor:pointer">← Voltar</button></div>'
    +'<div id="area-ponto"></div>';
  abrirPonto();
  window.scrollTo(0,0);
}

function fazerLogout() {
  usuarioAtual = null;
  document.getElementById("telaLogin").style.display = "flex";
  document.getElementById("appHeader").style.display = "none";
  document.getElementById("bottomNav").style.display = "none";
  document.getElementById("inputUsuario").value = "";
  document.getElementById("inputSenha").value = "";
  document.getElementById("erroLogin").style.display = "none";
  document.getElementById("conteudo").innerHTML = "";
  document.getElementById("conteudo").style.display = "none";
  document.querySelectorAll('.pagina').forEach(p => p.classList.remove('ativa'));
  document.getElementById('pag-inicio').classList.add('ativa');
}

function verificarPermissao(modulo) {
  if(!usuarioAtual) return false;
  if(usuarioAtual.perfil==="master") return true;
  if(usuarioAtual.perfil==="financeiro") {
    if(modulo==="gerenciarUsuarios") return false;
    return true;
  }
  if(usuarioAtual.perfil==="dono") {
    if(modulo==="gerenciarUsuarios") return false;
    if(modulo==="financeiro" || modulo==="prolabore") return "somente-leitura";
    return true;
  }
  if(usuarioAtual.perfil==="funcionario") {
    return (modulo==="diario" || modulo==="ponto" || modulo==="folhaPonto");
  }
  if(usuarioAtual.perfil==="marketing") {
    return (modulo==="leads" || modulo==="campanhas" || modulo==="dashboardMarketing" || modulo==="participacaoMarketing");
  }
  return false;
}

function podeEditar(modulo) {
  var p = verificarPermissao(modulo);
  return p === true;
}

function telaGerenciarUsuarios() {
  if(usuarioAtual.perfil !== "master"){ return '<p style="color:red;padding:16px">Acesso negado.</p>'; }
  var donos        = usuariosApp.filter(function(u){ return u.perfil==="dono"; }).length;
  var financeiros  = usuariosApp.filter(function(u){ return u.perfil==="financeiro"; }).length;
  var funcionariosU= usuariosApp.filter(function(u){ return u.perfil==="funcionario"; }).length;
  return '<h2>Gerenciar Usuarios</h2>'
  +'<div class="card" style="background:#e8f0fe;margin-bottom:12px">'
  +'<p style="font-size:0.85rem">👑 <strong>Master:</strong> 1 | 👷 <strong>Donos:</strong> '+donos+' | 💰 <strong>Financeiro:</strong> '+financeiros+' | 🛠️ <strong>Funcionários:</strong> '+funcionariosU+'</p>'
  +'</div>'
  +'<div class="card">'
  +'<div style="display:flex;align-items:center;gap:14px;margin-bottom:10px">'
  +'<div id="previewFotoNovoUser" style="width:64px;height:64px;border-radius:50%;background:#e5e7eb;display:flex;align-items:center;justify-content:center;font-size:1.6rem;color:#9ca3af;overflow:hidden;flex-shrink:0;background-size:cover;background-position:center">📷</div>'
  +'<div style="flex:1">'
  +'<button type="button" onclick="document.getElementById(\'fotoNovoUser\').click()" style="background:#1a73e8;color:white;border:none;border-radius:8px;padding:8px 14px;font-size:0.85rem;cursor:pointer;width:100%">📷 Adicionar Foto</button>'
  +'<input type="file" id="fotoNovoUser" accept="image/*" style="display:none" onchange="carregarFotoNovoUser(this)"/>'
  +'</div></div>'
  +'<label>Nome completo</label><input type="text" id="nomeNovoUser" placeholder="Ex: Maria Silva"/>'
  +'<label>Usuario (login)</label><input type="text" id="loginNovoUser" placeholder="Ex: maria.silva"/>'
  +'<label>Senha</label><input type="password" id="senhaNovoUser" placeholder="Minimo 6 caracteres"/>'
  +'<label>Perfil</label>'
  +'<select id="perfilNovoUser">'
  +'<option value="dono">👷 Dono</option>'
  +'<option value="financeiro">💰 Financeiro</option>'
  +'<option value="funcionario">🛠️ Funcionário</option>'
  +'<option value="marketing">📣 Marketing</option>'
  +'</select>'
  +'<button onclick="criarUsuario()">+ Criar Usuario</button>'
  +'</div>'
  +'<div id="listaUsuarios"></div>';
}

var _fotoNovoUserBase64 = "";

function carregarFotoNovoUser(input) {
  var f = input.files && input.files[0];
  if (!f) return;
  redimensionarImagem(f, 256, function(b64){
    _fotoNovoUserBase64 = b64;
    var prev = document.getElementById("previewFotoNovoUser");
    if (prev) {
      prev.style.backgroundImage = 'url('+b64+')';
      prev.innerHTML = '';
    }
  });
}

// Redimensiona uma imagem para no máximo `max` pixels (lado maior) e retorna base64 JPEG.
function redimensionarImagem(file, max, cb) {
  var reader = new FileReader();
  reader.onload = function(e){
    var img = new Image();
    img.onload = function(){
      var w = img.width, h = img.height;
      if (w > h && w > max) { h = Math.round(h * max / w); w = max; }
      else if (h > max) { w = Math.round(w * max / h); h = max; }
      var canvas = document.createElement("canvas");
      canvas.width = w; canvas.height = h;
      canvas.getContext("2d").drawImage(img, 0, 0, w, h);
      cb(canvas.toDataURL("image/jpeg", 0.8));
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function criarUsuario() {
  var nome   = document.getElementById("nomeNovoUser").value.trim();
  var login  = document.getElementById("loginNovoUser").value.trim();
  var senha  = document.getElementById("senhaNovoUser").value.trim();
  var perfil = document.getElementById("perfilNovoUser").value;
  if(!nome||!login||senha.length<6){ alert("Preencha todos os campos! Senha minimo 6 caracteres."); return; }
  if(usuariosApp.find(function(u){ return u.usuario===login; })){ alert("Usuario ja existe!"); return; }
  usuariosApp.push({ usuario:login, senha:senha, perfil:perfil, nome:nome, foto:_fotoNovoUserBase64 || "" });
  salvar("usuariosApp", usuariosApp);
  _fotoNovoUserBase64 = "";
  renderListaUsuarios();
  document.getElementById("nomeNovoUser").value="";
  document.getElementById("loginNovoUser").value="";
  document.getElementById("senhaNovoUser").value="";
  var prev = document.getElementById("previewFotoNovoUser");
  if (prev) { prev.style.backgroundImage = ""; prev.innerHTML = "📷"; }
  var inp = document.getElementById("fotoNovoUser"); if (inp) inp.value = "";
}

function rotuloPerfil(p) {
  if(p==="master")      return {cor:"#1a73e8", label:"👑 Master"};
  if(p==="dono")        return {cor:"#fb8c00", label:"👷 Dono"};
  if(p==="financeiro")  return {cor:"#43a047", label:"💰 Financeiro"};
  if(p==="funcionario") return {cor:"#7c3aed", label:"🛠️ Funcionário"};
  if(p==="marketing")   return {cor:"#e91e63", label:"📣 Marketing"};
  return {cor:"#888", label:p||"—"};
}

function iniciaisDe(nome) {
  return (nome||"?").split(' ').filter(Boolean).map(function(n){ return n[0]; }).join('').toUpperCase().slice(0,2);
}

function avatarHTML(u, size) {
  size = size || 40;
  var ini = iniciaisDe(u && u.nome);
  if (u && u.foto) {
    return '<div style="width:'+size+'px;height:'+size+'px;border-radius:50%;background-image:url('+u.foto+');background-size:cover;background-position:center;flex-shrink:0;border:2px solid #e5e7eb"></div>';
  }
  var fs = Math.max(0.7, size/40);
  return '<div style="width:'+size+'px;height:'+size+'px;border-radius:50%;background:linear-gradient(135deg,#1a73e8,#1557b0);color:white;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:'+fs+'rem;flex-shrink:0">'+ini+'</div>';
}

// Aplica avatar (foto ou iniciais) num elemento existente.
function aplicarAvatar(elId, u) {
  var el = document.getElementById(elId);
  if (!el || !u) return;
  if (u.foto) {
    el.style.backgroundImage = 'url('+u.foto+')';
    el.style.backgroundSize = 'cover';
    el.style.backgroundPosition = 'center';
    el.textContent = '';
  } else {
    el.style.backgroundImage = '';
    el.textContent = iniciaisDe(u.nome);
  }
}

function renderListaUsuarios() {
  var el = document.getElementById("listaUsuarios");
  if(!el) return;
  var html="";
  usuariosApp.forEach(function(u, idx){
    var r = rotuloPerfil(u.perfil);
    html += '<div style="background:white;border-radius:12px;padding:14px;margin-bottom:8px;box-shadow:0 2px 6px rgba(0,0,0,0.07);display:flex;justify-content:space-between;align-items:center;gap:10px">'
      +'<div style="display:flex;align-items:center;gap:12px;min-width:0;flex:1">'
      +avatarHTML(u, 44)
      +'<div style="min-width:0"><div style="font-weight:bold;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+u.nome+'</div>'
      +'<div style="font-size:0.8rem;color:#888">@'+u.usuario+'</div></div>'
      +'</div>'
      +'<div style="display:flex;align-items:center;gap:8px;flex-shrink:0">'
      +'<span style="background:'+r.cor+';color:white;border-radius:12px;padding:3px 10px;font-size:0.78rem;white-space:nowrap">'+r.label+'</span>'
      +(u.perfil!=="master"?'<span onclick="editarUsuario('+idx+')" style="color:#1a73e8;cursor:pointer" title="Editar">✏️</span>':'<span onclick="editarUsuario('+idx+')" style="color:#1a73e8;cursor:pointer" title="Editar foto">📷</span>')
      +(u.perfil!=="master"?'<span onclick="removerUsuario('+idx+')" style="color:red;cursor:pointer">🗑️</span>':'')
      +'</div></div>';
  });
  el.innerHTML = '<div class="card">'+html+'</div>';
}

var _fotoEditUserBase64 = null; // null = não alterada, "" = remover, string = nova
var _editandoUserIdx = -1;

function editarUsuario(idx) {
  var u = usuariosApp[idx];
  if(!u) return;
  _editandoUserIdx = idx;
  _fotoEditUserBase64 = null;
  var ehMaster = u.perfil === "master";

  var overlay = document.createElement("div");
  overlay.id = "modalEditUser";
  overlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,0.55);display:flex;align-items:center;justify-content:center;z-index:10000;padding:16px;overflow-y:auto";

  var fotoStyle = u.foto
    ? 'background-image:url('+u.foto+');background-size:cover;background-position:center'
    : 'background:linear-gradient(135deg,#1a73e8,#1557b0);color:white;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:1.6rem';
  var fotoTexto = u.foto ? '' : iniciaisDe(u.nome);

  overlay.innerHTML =
    '<div style="background:white;border-radius:14px;padding:18px;max-width:420px;width:100%;box-shadow:0 10px 40px rgba(0,0,0,0.25)">'
    +'<h3 style="margin:0 0 14px;font-size:1.05rem">Editar Usuário</h3>'
    +'<div style="display:flex;flex-direction:column;align-items:center;margin-bottom:14px">'
    +'<div id="previewFotoEditUser" style="width:90px;height:90px;border-radius:50%;'+fotoStyle+';margin-bottom:10px;border:3px solid #e5e7eb">'+fotoTexto+'</div>'
    +'<div style="display:flex;gap:8px">'
    +'<button type="button" onclick="document.getElementById(\'fotoEditUser\').click()" style="background:#1a73e8;color:white;border:none;border-radius:8px;padding:8px 14px;font-size:0.82rem;cursor:pointer">📷 Trocar Foto</button>'
    +(u.foto?'<button type="button" onclick="removerFotoEditUser()" style="background:#fce8e6;color:#dc2626;border:none;border-radius:8px;padding:8px 14px;font-size:0.82rem;cursor:pointer">Remover</button>':'')
    +'</div>'
    +'<input type="file" id="fotoEditUser" accept="image/*" style="display:none" onchange="trocarFotoEditUser(this)"/>'
    +'</div>'
    +'<label style="font-size:0.85rem;color:#555">Nome completo</label>'
    +'<input type="text" id="editNome" value="'+(u.nome||"").replace(/"/g,"&quot;")+'" style="width:100%;padding:10px;border:1px solid #ddd;border-radius:8px;margin:6px 0 10px;font-size:0.95rem"/>'
    +(ehMaster ? '' :
      '<label style="font-size:0.85rem;color:#555">Usuário (login)</label>'
      +'<input type="text" id="editLogin" value="'+(u.usuario||"").replace(/"/g,"&quot;")+'" style="width:100%;padding:10px;border:1px solid #ddd;border-radius:8px;margin:6px 0 10px;font-size:0.95rem"/>'
      +'<label style="font-size:0.85rem;color:#555">Nova senha <span style="color:#999;font-weight:normal">(deixe em branco para manter)</span></label>'
      +'<input type="password" id="editSenha" placeholder="Mínimo 6 caracteres" style="width:100%;padding:10px;border:1px solid #ddd;border-radius:8px;margin:6px 0 10px;font-size:0.95rem"/>'
      +'<label style="font-size:0.85rem;color:#555">Perfil</label>'
      +'<select id="editPerfil" style="width:100%;padding:10px;border:1px solid #ddd;border-radius:8px;margin:6px 0 14px;font-size:0.95rem">'
      +'<option value="dono"'+(u.perfil==="dono"?" selected":"")+'>👷 Dono</option>'
      +'<option value="financeiro"'+(u.perfil==="financeiro"?" selected":"")+'>💰 Financeiro</option>'
      +'<option value="funcionario"'+(u.perfil==="funcionario"?" selected":"")+'>🛠️ Funcionário</option>'
      +'<option value="marketing"'+(u.perfil==="marketing"?" selected":"")+'>📣 Marketing</option>'
      +'</select>')
    +'<div style="display:flex;gap:8px;margin-top:6px">'
    +'<button onclick="document.getElementById(\'modalEditUser\').remove()" style="flex:1;background:#e5e7eb;color:#374151">Cancelar</button>'
    +'<button onclick="salvarEdicaoUsuario()" style="flex:1;background:#1a73e8">Salvar</button>'
    +'</div>'
    +'</div>';
  document.body.appendChild(overlay);
}

function trocarFotoEditUser(input) {
  var f = input.files && input.files[0];
  if (!f) return;
  redimensionarImagem(f, 256, function(b64){
    _fotoEditUserBase64 = b64;
    var prev = document.getElementById("previewFotoEditUser");
    if (prev) {
      prev.style.backgroundImage = 'url('+b64+')';
      prev.style.backgroundSize = 'cover';
      prev.style.backgroundPosition = 'center';
      prev.style.background = '';
      prev.style.backgroundImage = 'url('+b64+')';
      prev.style.backgroundSize = 'cover';
      prev.style.backgroundPosition = 'center';
      prev.textContent = '';
    }
  });
}

function removerFotoEditUser() {
  _fotoEditUserBase64 = "";
  var u = usuariosApp[_editandoUserIdx];
  var prev = document.getElementById("previewFotoEditUser");
  if (prev) {
    prev.style.backgroundImage = '';
    prev.style.background = 'linear-gradient(135deg,#1a73e8,#1557b0)';
    prev.style.color = 'white';
    prev.style.display = 'flex';
    prev.style.alignItems = 'center';
    prev.style.justifyContent = 'center';
    prev.style.fontWeight = '800';
    prev.style.fontSize = '1.6rem';
    prev.textContent = iniciaisDe(u && u.nome);
  }
}

function salvarEdicaoUsuario() {
  var idx = _editandoUserIdx;
  var u = usuariosApp[idx];
  if (!u) return;
  var nome = (document.getElementById("editNome").value || "").trim();
  if (!nome) { alert("Nome é obrigatório."); return; }
  u.nome = nome;

  if (u.perfil !== "master") {
    var login = (document.getElementById("editLogin").value || "").trim();
    var senha = document.getElementById("editSenha").value || "";
    var perfil = document.getElementById("editPerfil").value;
    if (!login) { alert("Login é obrigatório."); return; }
    if (senha && senha.length < 6) { alert("Senha mínimo 6 caracteres."); return; }
    if (usuariosApp.find(function(x,i){ return i!==idx && x.usuario===login; })) { alert("Usuário já existe!"); return; }
    u.usuario = login;
    if (senha) u.senha = senha;
    u.perfil = perfil;
  }

  if (_fotoEditUserBase64 !== null) {
    u.foto = _fotoEditUserBase64; // pode ser nova string ou "" (remover)
  }

  salvar("usuariosApp", usuariosApp);
  // Se está editando o próprio usuário logado, atualiza referência e avatares.
  if (usuarioAtual && usuarioAtual.usuario === u.usuario) {
    usuarioAtual.nome = u.nome;
    usuarioAtual.foto = u.foto;
    aplicarAvatar("avatarInicial", usuarioAtual);
    aplicarAvatar("avatarPerfil", usuarioAtual);
    var np = document.getElementById("nomePerfil"); if (np) np.textContent = usuarioAtual.nome;
  }
  document.getElementById("modalEditUser").remove();
  renderListaUsuarios();
}

function removerUsuario(idx) {
  if(!confirm("Remover usuario "+usuariosApp[idx].nome+"?")) return;
  usuariosApp.splice(idx,1);
  salvar("usuariosApp", usuariosApp);
  renderListaUsuarios();
}

function abrirModulo(modulo) {
  var conteudo = document.getElementById("conteudo");
  var conteudoInterno = document.getElementById("conteudo-interno");
  if (!conteudo || !conteudoInterno) {
    alert("Area de conteudo nao encontrada. Recarregue a pagina.");
    return;
  }

  try {
    var perm = verificarPermissao(modulo);
    if (perm === false) {
      conteudo.style.display = "block";
      conteudoInterno.innerHTML = '<div class="card"><h2>Acesso negado</h2><p>Seu perfil não tem permissão para acessar esta seção.</p></div>';
      window.scrollTo(0,0);
      return;
    }

    document.querySelectorAll(".pagina").forEach(function(p){ p.classList.remove("ativa"); });
    document.querySelectorAll(".nav-item").forEach(function(n){ n.classList.remove("ativo"); });
    conteudo.style.display = "block";
    conteudoInterno.innerHTML = '<div class="card"><p>Carregando...</p></div>';

    if(modulo === "dashboard") {
      var pagInicio = document.getElementById("pag-inicio");
      var navInicio = document.getElementById("nav-inicio");
      if (pagInicio) pagInicio.classList.add("ativa");
      if (navInicio) navInicio.classList.add("ativo");
      conteudo.style.display = "none";
      atualizarDashboard();
      window.scrollTo(0,0);
      return;
    }

    var telas = {
      diario: telaDiario,
      registros: telaRegistros,
      relatorio: telaRelatorio,
      gerenciarUsuarios: telaGerenciarUsuarios,
      materiais: telaTabelaMateriais,
      clientes: telaClientes,
      orcamentos: telaOrcamentos,
      custos: telaCustos,
      funcionarios: telaFuncionarios,
      financeiro: telaFinanceiro,
      prolabore: telaProlabore,
      obras: telaObras,
      agenda: telaAgenda,
      evolucao: telaEvolucao
    };

    if (!telas[modulo]) {
      conteudoInterno.innerHTML = '<div class="card"><h2>Secao nao encontrada</h2><p>Volte ao inicio e tente novamente.</p></div>';
      window.scrollTo(0,0);
      return;
    }

    var html = telas[modulo]();
    conteudoInterno.innerHTML = html || '<div class="card"><h2>Secao vazia</h2><p>Nenhum conteudo disponivel para esta secao.</p></div>';

    if(modulo === "orcamentos") {
      materiais = [{desc:"",unid:"m",qtd:0,unit:0}];
      maoDeObra = [{desc:"",unid:"h",qtd:0,unit:0}];
      renderMateriais();
      renderMaoDeObra();
      renderOrcamentosSalvos();
    }
    if(modulo === "custos")            renderCustos();
    if(modulo === "funcionarios")      renderFuncionarios();
    if(modulo === "financeiro")        renderFinanceiro();
    if(modulo === "prolabore")         renderProlabore();
    if(modulo === "clientes")          renderClientes();
    if(modulo === "materiais")         renderTabelaMateriais();
    if(modulo === "gerenciarUsuarios") renderListaUsuarios();
    if(modulo === "relatorio")         renderRelatorio();
    if(modulo === "diario")            renderDiarioHoje();
    if(modulo === "registros")         renderRegistros();
    if(modulo === "obras")             renderObras();
    if(modulo === "agenda")            renderAgenda();
    if(modulo === "evolucao")          renderEvolucao();
    window.scrollTo(0,0);
  } catch (e) {
    console.error("Erro ao abrir modulo "+modulo+":", e);
    conteudo.style.display = "block";
    conteudoInterno.innerHTML = '<div class="card"><h2>Erro ao abrir esta secao</h2><p>Recarregue a pagina e tente novamente.</p><p style="font-size:0.78rem;color:#9CA3AF">'+(e && e.message ? e.message : e)+'</p></div>';
    window.scrollTo(0,0);
  }
}

function telaOrcamentos() {
  return '<h2>Orcamentos</h2>'
  +'<div id="listaOrcamentosSalvos"></div>'
  +'<div class="card">'
  +'<label>No do Orcamento</label><input type="text" id="numOrc" placeholder="Ex: ORC-001"/>'
  +'<label>Cliente</label><input type="text" id="cliente" placeholder="Nome do cliente"/>'
  +'<label>Endereco da Obra</label><input type="text" id="enderecoObra" placeholder="Endereco"/>'
  +'<label>Descricao</label><input type="text" id="descServico" placeholder="Escopo"/>'
  +'</div>'
  +'<div class="card"><h3>Materiais</h3><div id="listaMateriais"></div>'
  +'<button onclick="adicionarMaterial()" style="background:#28a745;">+ Adicionar Material</button></div>'
  +'<div class="card"><h3>Mao de Obra</h3><div id="listaMaoDeObra"></div>'
  +'<button onclick="adicionarMaoDeObra()" style="background:#28a745;">+ Adicionar Servico</button></div>'
  +'<div class="card"><h3>Custos Extras</h3>'
  +'<label>Frete (R$)</label><input type="number" id="frete" placeholder="0.00" oninput="calcularOrcamento()"/>'
  +'<label>EPI e Ferramentas (R$)</label><input type="number" id="epi" placeholder="0.00" oninput="calcularOrcamento()"/>'
  +'<label>Outros (R$)</label><input type="number" id="outros" placeholder="0.00" oninput="calcularOrcamento()"/>'
  +'<p style="color:#888;font-size:0.8rem;margin-top:8px">Taxa adm. materiais 10% automatica</p></div>'
  +'<div class="card"><h3>Resumo</h3>'
  +'<label>Margem de Lucro (%)</label><input type="number" id="margem" value="25" oninput="calcularOrcamento()"/>'
  +'<label>Entrada (%)</label><input type="number" id="percEntrada" value="50" oninput="calcularOrcamento()"/>'
  +'<label>Prazo</label><input type="text" id="prazo" placeholder="Ex: 10 dias uteis"/>'
  +'<label>Garantia</label><input type="text" id="garantia" placeholder="Ex: 6 meses"/></div>'
  +'<button onclick="calcularOrcamento()">Gerar Orcamento</button>'
  +'<div id="resultadoOrcamento"></div>';
}

function adicionarMaterial()  { materiais.push({desc:"",unid:"un",qtd:0,unit:0}); renderMateriais(); }
function adicionarMaoDeObra() { maoDeObra.push({desc:"",unid:"hora",qtd:0,unit:0});  renderMaoDeObra(); }

function _parseDec(v){ if(v==null) return 0; return parseFloat(String(v).replace(',','.'))||0; }
function _atualizarTotalLinha(tipo, i){
  var arr = (tipo==='mat') ? materiais : maoDeObra;
  var item = arr[i]; if(!item) return;
  var t = (item.qtd||0)*(item.unit||0);
  var sp = document.getElementById('total_'+tipo+'_'+i);
  if(sp) sp.textContent = 'Total: R$ '+t.toFixed(2);
}

function renderMateriais() {
  var el = document.getElementById("listaMateriais");
  if(!el) return;
  var html = "";
  for(var i=0;i<materiais.length;i++){
    var m = materiais[i];
    html += '<div style="border:1px solid #eee;border-radius:8px;padding:10px;margin-top:8px;">'
    +'<input type="text" placeholder="Descricao" value="'+m.desc+'" oninput="materiais['+i+'].desc=this.value" style="width:100%;padding:8px;border:1px solid #ddd;border-radius:6px;margin-bottom:6px;font-size:0.9rem"/>'
    +'<div style="display:flex;gap:6px;">'
    +'<input type="text" placeholder="Unid" value="'+m.unid+'" oninput="materiais['+i+'].unid=this.value" style="width:55px;padding:8px;border:1px solid #ddd;border-radius:6px;font-size:0.9rem"/>'
    +'<input type="text" inputmode="decimal" placeholder="Qtd" value="'+(m.qtd||"")+'" oninput="materiais['+i+'].qtd=_parseDec(this.value);_atualizarTotalLinha(\'mat\','+i+');calcularOrcamento()" style="flex:1;padding:8px;border:1px solid #ddd;border-radius:6px;font-size:0.9rem"/>'
    +'<input type="text" inputmode="decimal" placeholder="R$ Unit" value="'+(m.unit||"")+'" oninput="materiais['+i+'].unit=_parseDec(this.value);_atualizarTotalLinha(\'mat\','+i+');calcularOrcamento()" style="flex:1;padding:8px;border:1px solid #ddd;border-radius:6px;font-size:0.9rem"/>'
    +'</div>'
    +'<div style="display:flex;justify-content:space-between;margin-top:6px;">'
    +'<span id="total_mat_'+i+'" style="color:#1a73e8;font-weight:bold;font-size:0.9rem">Total: R$ '+((m.qtd||0)*(m.unit||0)).toFixed(2)+'</span>'
    +'<span onclick="materiais.splice('+i+',1);renderMateriais();calcularOrcamento()" style="color:red;font-size:0.8rem;cursor:pointer">remover</span>'
    +'</div></div>';
  }
  el.innerHTML = html;
}

function setMOExecutor(idx, val) {
  // val = "funcionario" | nome do sócio
  var socios = (configSocios && configSocios.socios && configSocios.socios.length)
    ? configSocios.socios
    : [{nome:"João Pedro"},{nome:"Henrique"}];
  if (val !== "funcionario") {
    // Garante que seleciona o primeiro sócio quando clica em "Sócio"
    var epAtual = maoDeObra[idx].executadoPor || "funcionario";
    if (epAtual === "funcionario") val = socios[0] ? socios[0].nome : val;
  }
  maoDeObra[idx].executadoPor = val;
  renderMaoDeObra();
  calcularOrcamento();
}

function renderMaoDeObra() {
  var el = document.getElementById("listaMaoDeObra");
  if(!el) return;
  var socios = (configSocios && configSocios.socios && configSocios.socios.length)
    ? configSocios.socios
    : [{nome:"João Pedro"},{nome:"Henrique"}];
  var html = "";
  for(var i=0;i<maoDeObra.length;i++){
    var s = maoDeObra[i];
    var u = s.unid;
    if(u==='h'||u==='hr'||u==='hora') u='hora';
    else if(u==='d'||u==='dia'||u==='diária'||u==='diaria') u='diaria';
    else u='hora';
    s.unid = u;
    var ep = s.executadoPor || "funcionario";
    var isSocio = ep !== "funcionario";
    html += '<div style="border:1px solid #eee;border-radius:8px;padding:10px;margin-top:8px;">'
      +'<input type="text" placeholder="Servico" value="'+s.desc+'" oninput="maoDeObra['+i+'].desc=this.value" style="width:100%;padding:8px;border:1px solid #ddd;border-radius:6px;margin-bottom:6px;font-size:0.9rem"/>'
      // Seletor interno executor
      +'<div style="display:flex;gap:6px;margin-bottom:6px">'
      +'<button type="button" onclick="setMOExecutor('+i+',\'funcionario\')" style="flex:1;padding:5px 4px;border-radius:6px;border:1px solid '+(isSocio?'#ddd':'#1a73e8')+';background:'+(isSocio?'#f5f5f5':'#e8f0fe')+';color:'+(isSocio?'#888':'#1a73e8')+';font-size:0.76rem;cursor:pointer;font-weight:'+(isSocio?'normal':'bold')+'">👷 Funcionário</button>'
      +'<button type="button" onclick="setMOExecutor('+i+',\'socio\')" style="flex:1;padding:5px 4px;border-radius:6px;border:1px solid '+(isSocio?'#43a047':'#ddd')+';background:'+(isSocio?'#e8f5e9':'#f5f5f5')+';color:'+(isSocio?'#2e7d32':'#888')+';font-size:0.76rem;cursor:pointer;font-weight:'+(isSocio?'bold':'normal')+'">🤝 Sócio</button>'
      +'</div>'
      +(isSocio
        ? '<select onchange="maoDeObra['+i+'].executadoPor=this.value;calcularOrcamento()" style="width:100%;padding:7px;border:1px solid #a5d6a7;border-radius:6px;font-size:0.85rem;background:#f9fff9;margin-bottom:6px">'+socios.map(function(sc){ return '<option value="'+sc.nome+'"'+(ep===sc.nome?' selected':'')+'>'+sc.nome+'</option>'; }).join('')+'</select>'
        : '')
      +'<div style="display:flex;gap:6px;">'
      +'<select onchange="maoDeObra['+i+'].unid=this.value" style="width:90px;padding:8px;border:1px solid #ddd;border-radius:6px;font-size:0.9rem;background:#fff">'
      +'<option value="hora"'+(u==='hora'?' selected':'')+'>Hora</option>'
      +'<option value="diaria"'+(u==='diaria'?' selected':'')+'>Diária</option>'
      +'</select>'
      +'<input type="text" inputmode="decimal" placeholder="Qtd" value="'+(s.qtd||"")+'" oninput="maoDeObra['+i+'].qtd=_parseDec(this.value);_atualizarTotalLinha(\'mao\','+i+');calcularOrcamento()" style="flex:1;padding:8px;border:1px solid #ddd;border-radius:6px;font-size:0.9rem"/>'
      +'<input type="text" inputmode="decimal" placeholder="R$ Unit" value="'+(s.unit||"")+'" oninput="maoDeObra['+i+'].unit=_parseDec(this.value);_atualizarTotalLinha(\'mao\','+i+');calcularOrcamento()" style="flex:1;padding:8px;border:1px solid #ddd;border-radius:6px;font-size:0.9rem"/>'
      +'</div>'
      +'<div style="display:flex;justify-content:space-between;margin-top:6px;">'
      +'<span id="total_mao_'+i+'" style="color:'+(isSocio?'#2e7d32':'#1a73e8')+';font-weight:bold;font-size:0.9rem">Total: R$ '+((s.qtd||0)*(s.unit||0)).toFixed(2)+(isSocio?' 🤝':'')+'</span>'
      +'<span onclick="maoDeObra.splice('+i+',1);renderMaoDeObra();calcularOrcamento()" style="color:red;font-size:0.8rem;cursor:pointer">remover</span>'
      +'</div></div>';
  }
  el.innerHTML = html;
}

function calcularOrcamento() {
  if(!document.getElementById("listaMateriais")) return;
  var subMat=0; for(var i=0;i<materiais.length;i++) subMat+=materiais[i].qtd*materiais[i].unit;
  var subMao=0; for(var i=0;i<maoDeObra.length;i++) subMao+=maoDeObra[i].qtd*maoDeObra[i].unit;
  var taxaAdm=subMat*0.10;
  var frete=_parseDec(document.getElementById("frete").value);
  var epi=_parseDec(document.getElementById("epi").value);
  var outros=_parseDec(document.getElementById("outros").value);
  var extras=frete+epi+outros;
  var base=subMat+subMao+taxaAdm+extras;
  var margem=_parseDec(document.getElementById("margem").value)||25;
  var total=base*(1+margem/100);
  var percEnt=_parseDec(document.getElementById("percEntrada").value)||50;
  var entrada=total*(percEnt/100);
  var numOrc=document.getElementById("numOrc").value||"ORC-001";
  var cliente=document.getElementById("cliente").value||"";
  var prazo=document.getElementById("prazo").value||"__ dias uteis";
  var garantia=document.getElementById("garantia").value||"__ meses";
  window._orcAtual={numOrc:numOrc,subMat:subMat,subMao:subMao,taxaAdm:taxaAdm,extras:extras};

  // Controle Interno — separar MO por executor (não vai para o PDF do cliente)
  var subMaoFunc=0, subMaoSocios={};
  for(var i=0;i<maoDeObra.length;i++){
    var s=maoDeObra[i]; var val=s.qtd*s.unit; var ep=s.executadoPor||"funcionario";
    if(ep==="funcionario") subMaoFunc+=val;
    else subMaoSocios[ep]=(subMaoSocios[ep]||0)+val;
  }
  var htmlControleInterno='<div style="margin-top:14px;padding-top:12px;border-top:2px dashed #ccc">'
    +'<p style="font-size:0.8rem;color:#888;margin-bottom:6px;font-weight:bold">── Controle Interno ──</p>'
    +'<p style="font-size:0.88rem">🔧 <strong>M.O. Funcionários:</strong> <span style="color:#e53935">R$ '+subMaoFunc.toFixed(2)+'</span> <span style="font-size:0.75rem;color:#aaa">(vai para custo da obra)</span></p>';
  var totalSocios=0;
  Object.keys(subMaoSocios).forEach(function(nome){
    var v=subMaoSocios[nome]; totalSocios+=v;
    htmlControleInterno+='<p style="font-size:0.88rem">🤝 <strong>M.O. '+nome+':</strong> <span style="color:#2e7d32">R$ '+v.toFixed(2)+'</span> <span style="font-size:0.75rem;color:#aaa">(vai para pró-labore — não é custo)</span></p>';
  });
  if(!totalSocios) htmlControleInterno+='<p style="font-size:0.88rem;color:#aaa">🤝 M.O. Sócios: R$ 0,00</p>';
  htmlControleInterno+='</div>';

  document.getElementById("resultadoOrcamento").innerHTML=
    '<div class="card resultado" style="margin-top:12px;">'
    +'<h3>'+numOrc+' - '+cliente+'</h3><hr/>'
    +'<p><strong>Materiais:</strong> R$ '+subMat.toFixed(2)+'</p>'
    +'<p><strong>Mao de Obra:</strong> R$ '+subMao.toFixed(2)+'</p>'
    +'<p><strong>Taxa Adm. (10%):</strong> R$ '+taxaAdm.toFixed(2)+'</p>'
    +'<p><strong>Extras:</strong> R$ '+extras.toFixed(2)+'</p>'
    +'<p><strong>Base:</strong> R$ '+base.toFixed(2)+'</p>'
    +'<p><strong>Lucro ('+margem+'%):</strong> R$ '+(total-base).toFixed(2)+'</p><hr/>'
    +'<p style="font-size:1.1rem;color:#1a73e8"><strong>OPCAO 1 - Com Materiais: R$ '+total.toFixed(2)+'</strong></p>'
    +'<p><strong>OPCAO 2 - So Mao de Obra: R$ '+subMao.toFixed(2)+'</strong></p><hr/>'
    +'<p><strong>Entrada ('+percEnt+'%):</strong> R$ '+entrada.toFixed(2)+'</p>'
    +'<p><strong>Restante:</strong> R$ '+(total-entrada).toFixed(2)+'</p>'
    +'<p><strong>Prazo:</strong> '+prazo+' | <strong>Garantia:</strong> '+garantia+'</p>'
    +htmlControleInterno
    +'<hr/>'
    +'<button onclick="salvarOrcamento()" style="background:#1a73e8;">💾 Salvar Orçamento</button>'
    +'<button onclick="enviarParaCustos()" style="background:#ff6d00;margin-top:8px;">Enviar para Custos de Obra</button>'
    +'<button onclick="gerarPDF()" style="background:#28a745;margin-top:8px;">Gerar PDF / WhatsApp</button>'
    +'</div>';
}

function salvarOrcamento() {
  var o = window._orcAtual;
  if(!o){ alert("Gere um orcamento primeiro!"); return; }
  var numOrc   = document.getElementById("numOrc").value || o.numOrc || "ORC-001";
  var cliente  = document.getElementById("cliente").value || "";
  var endereco = document.getElementById("enderecoObra").value || "";
  var descServ = document.getElementById("descServico").value || "";
  var prazo    = document.getElementById("prazo").value || "";
  var garantia = document.getElementById("garantia").value || "";
  var margem   = parseFloat(document.getElementById("margem").value)||25;
  var percEnt  = parseFloat(document.getElementById("percEntrada").value)||50;
  var frete    = parseFloat(document.getElementById("frete").value)||0;
  var epi      = parseFloat(document.getElementById("epi").value)||0;
  var outros   = parseFloat(document.getElementById("outros").value)||0;
  var base     = o.subMat + o.subMao + o.taxaAdm + o.extras;
  var total    = base * (1 + margem/100);

  // Calcula parcela de MO dos sócios para excluir do custo (é faturamento)
  var _moSociosTotal = 0;
  maoDeObra.forEach(function(s){
    var ep = s.executadoPor || "funcionario";
    if (ep !== "funcionario") _moSociosTotal += (s.qtd * s.unit);
  });
  var custoSemSocios = base - _moSociosTotal; // custo real sem MO dos sócios

  var registro = {
    numOrc: numOrc, cliente: cliente, endereco: endereco, descServ: descServ,
    prazo: prazo, garantia: garantia, margem: margem, percEntrada: percEnt,
    frete: frete, epi: epi, outros: outros,
    materiais: JSON.parse(JSON.stringify(materiais)),
    maoDeObra: JSON.parse(JSON.stringify(maoDeObra)),
    subMat: o.subMat, subMao: o.subMao, taxaAdm: o.taxaAdm, extras: o.extras,
    base: base, total: total,
    moSociosTotal: _moSociosTotal,
    custoObra: custoSemSocios, custoTotal: custoSemSocios, valorTotal: total,
    data: new Date().toISOString().split("T")[0],
    criadoPor: usuarioAtual ? usuarioAtual.nome : ""
  };

  var idx = orcamentos.findIndex(function(x){ return x.numOrc === numOrc; });
  if(idx >= 0){
    if(!confirm("Já existe um orçamento "+numOrc+". Deseja sobrescrever?")) return;
    orcamentos[idx] = registro;
  } else {
    orcamentos.push(registro);
  }
  salvar("orcamentos", orcamentos);
  renderOrcamentosSalvos();
  alert("Orçamento "+numOrc+" salvo com sucesso!");
}

function renderOrcamentosSalvos() {
  var el = document.getElementById("listaOrcamentosSalvos");
  if(!el) return;
  if(!orcamentos || !orcamentos.length){
    el.innerHTML = '<div class="card" style="background:#f8fafc"><p style="color:#888;font-size:0.85rem;margin:0">📋 Nenhum orçamento salvo ainda.</p></div>';
    return;
  }
  var html = '<div class="card"><h3 style="margin-top:0">📋 Orçamentos Salvos ('+orcamentos.length+')</h3>';
  orcamentos.slice().reverse().forEach(function(o){
    var idx = orcamentos.indexOf(o);
    var dataFmt = o.data ? o.data.split("-").reverse().join("/") : "";
    html += '<div style="border:1px solid #eee;border-radius:8px;padding:10px;margin-top:8px;display:flex;justify-content:space-between;align-items:center;gap:8px">'
      +'<div style="flex:1">'
      +'<div style="font-weight:bold;color:#1a73e8">'+o.numOrc+' — '+(o.cliente||"Sem cliente")+'</div>'
      +'<div style="font-size:0.78rem;color:#888">📅 '+dataFmt+(o.descServ?' • '+o.descServ:'')+'</div>'
      +'<div style="font-size:0.9rem;font-weight:bold;color:#43a047;margin-top:2px">R$ '+(o.total||0).toFixed(2)+'</div>'
      +'</div>'
      +'<div style="display:flex;gap:6px">'
      +'<button onclick="carregarOrcamento('+idx+')" style="background:#1a73e8;color:white;border:none;border-radius:6px;padding:6px 10px;font-size:0.78rem;cursor:pointer">Abrir</button>'
      +'<button onclick="removerOrcamento('+idx+')" style="background:#e53935;color:white;border:none;border-radius:6px;padding:6px 10px;font-size:0.78rem;cursor:pointer">✕</button>'
      +'</div></div>';
  });
  html += '</div>';
  el.innerHTML = html;
}

function carregarOrcamento(idx) {
  var o = orcamentos[idx];
  if(!o) return;
  document.getElementById("numOrc").value = o.numOrc || "";
  document.getElementById("cliente").value = o.cliente || "";
  document.getElementById("enderecoObra").value = o.endereco || "";
  document.getElementById("descServico").value = o.descServ || "";
  document.getElementById("frete").value = o.frete || "";
  document.getElementById("epi").value = o.epi || "";
  document.getElementById("outros").value = o.outros || "";
  document.getElementById("margem").value = o.margem || 25;
  document.getElementById("percEntrada").value = o.percEntrada || 50;
  document.getElementById("prazo").value = o.prazo || "";
  document.getElementById("garantia").value = o.garantia || "";
  materiais = (o.materiais && o.materiais.length) ? JSON.parse(JSON.stringify(o.materiais)) : [{desc:"",unid:"m",qtd:0,unit:0}];
  maoDeObra = (o.maoDeObra && o.maoDeObra.length) ? JSON.parse(JSON.stringify(o.maoDeObra)) : [{desc:"",unid:"h",qtd:0,unit:0}];
  renderMateriais();
  renderMaoDeObra();
  calcularOrcamento();
  window.scrollTo(0, document.body.scrollHeight);
}

function removerOrcamento(idx) {
  if(!confirm("Remover este orçamento salvo?")) return;
  orcamentos.splice(idx, 1);
  salvar("orcamentos", orcamentos);
  renderOrcamentosSalvos();
}

function enviarParaCustos() {
  var o=window._orcAtual;
  if(!o){alert("Gere um orcamento primeiro!");return;}
  var hoje=new Date().toISOString().split("T")[0];

  // Separar MO por executor
  var subMaoFunc=0, subMaoSocios={};
  for(var i=0;i<maoDeObra.length;i++){
    var s=maoDeObra[i]; var val=s.qtd*s.unit; var ep=s.executadoPor||"funcionario";
    if(ep==="funcionario") subMaoFunc+=val;
    else subMaoSocios[ep]=(subMaoSocios[ep]||0)+val;
  }

  var itens=[
    {obra:o.numOrc,tipo:"Material",   desc:"Materiais do orcamento",           valor:o.subMat,    data:hoje, executadoPor:"funcionario"},
    {obra:o.numOrc,tipo:"Outro",      desc:"Taxa adm. 10%",                    valor:o.taxaAdm,   data:hoje, executadoPor:"funcionario"},
    {obra:o.numOrc,tipo:"Outro",      desc:"Extras",                           valor:o.extras,    data:hoje, executadoPor:"funcionario"}
  ];
  // MO de funcionários = custo real
  if(subMaoFunc>0) itens.push({obra:o.numOrc,tipo:"Mao de Obra",desc:"M.O. Funcionários",valor:subMaoFunc,data:hoje,executadoPor:"funcionario"});
  // MO de sócios: registrada com executadoPor = nome para rastrear,
  // mas na apuração do pró-labore entra como faturamento (não é custo dedutível)
  var totalMoSoc = 0;
  Object.keys(subMaoSocios).forEach(function(nome){
    if(subMaoSocios[nome]>0){
      itens.push({obra:o.numOrc,tipo:"Mao de Obra",desc:"M.O. Sócios",valor:subMaoSocios[nome],data:hoje,executadoPor:nome});
      totalMoSoc += subMaoSocios[nome];
    }
  });

  for(var i=0;i<itens.length;i++) if(itens[i].valor>0) custos.push(itens[i]);
  salvar("custos",custos);
  alert("Itens enviados para Custos de Obra!\nM.O. Funcionários (custo): R$ "+subMaoFunc.toFixed(2)+"\nM.O. Sócios (faturamento/lucro): R$ "+totalMoSoc.toFixed(2));
}

function telaCustos() {
  return '<h2>Custos de Obra</h2>'
  +'<div class="card">'
  +'<label>Nome da Obra</label><input type="text" id="nomeObra" placeholder="Ex: Casa Joao"/>'
  +'<label>Tipo</label>'
  +'<select id="tipoDespesa"><option>Material</option><option>Mao de Obra</option><option>Transporte</option><option>Equipamento</option><option>Outro</option></select>'
  +'<label>Descricao</label><input type="text" id="descDespesa" placeholder="Ex: Fio 2.5mm"/>'
  +'<label>Valor (R$)</label><input type="number" id="valorDespesa" placeholder="0.00"/>'
  +'<label>Data da Despesa</label><input type="date" id="dataDespesa"/>'
  +'<button onclick="adicionarCusto()">Adicionar Despesa</button>'
  +'</div><div id="listaCustos"></div><div id="totalCustos"></div>';
}

function adicionarCusto() {
  var obra  = document.getElementById("nomeObra").value;
  var tipo  = document.getElementById("tipoDespesa").value;
  var desc  = document.getElementById("descDespesa").value;
  var valor = parseFloat(document.getElementById("valorDespesa").value)||0;
  var data  = document.getElementById("dataDespesa").value||new Date().toISOString().split("T")[0];
  if(!obra||!desc||valor<=0){alert("Preencha todos os campos!");return;}
  custos.push({obra:obra,tipo:tipo,desc:desc,valor:valor,data:data});
  salvar("custos",custos); renderCustos();
  document.getElementById("descDespesa").value="";
  document.getElementById("valorDespesa").value="";
}

function renderCustos() {
  var total=0;
  for(var i=0;i<custos.length;i++) total+=custos[i].valor;
  var html="";
  for(var i=0;i<custos.length;i++){
    var c=custos[i];
    var dataFormatada=c.data?c.data.split("-").reverse().join("/"):"—";
    html+='<div style="padding:8px 0;border-bottom:1px solid #eee;">'
      +'<strong>'+c.tipo+'</strong> - '+c.desc+' ('+c.obra+')<br/>'
      +'<span style="font-size:0.78rem;color:#888">📅 '+dataFormatada+'</span><br/>'
      +'<span style="color:#1a73e8;font-weight:bold">R$ '+c.valor.toFixed(2)+'</span> '
      +'<span onclick="custos.splice('+i+',1);salvar(\'custos\',custos);renderCustos()" style="color:red;cursor:pointer;font-size:0.8rem">remover</span>'
      +'</div>';
  }
  document.getElementById("listaCustos").innerHTML='<div class="card">'+(html||"<p>Nenhuma despesa.</p>")+'</div>';
  document.getElementById("totalCustos").innerHTML='<div class="card" style="background:#1a73e8;color:white;text-align:center;"><strong>Total: R$ '+total.toFixed(2)+'</strong></div>';
}

function telaFuncionarios() {
  return '<h2>Funcionarios</h2>'
  +'<div class="card">'
  +'<label>Nome</label><input type="text" id="nomeFuncionario" placeholder="Ex: Carlos"/>'
  +'<label>Funcao</label><input type="text" id="funcaoFuncionario" placeholder="Ex: Eletricista"/>'
  +'<label>Salario (R$)</label><input type="number" id="salarioFuncionario" placeholder="0.00"/>'
  +'<label>Encargos (%)</label><input type="number" id="encargosFuncionario" placeholder="Ex: 70"/>'
  +'<button onclick="adicionarFuncionario()">Adicionar Funcionario</button>'
  +'</div><div id="listaFuncionarios"></div><div id="totalFolha"></div>';
}

function adicionarFuncionario() {
  var nome  =document.getElementById("nomeFuncionario").value;
  var funcao=document.getElementById("funcaoFuncionario").value;
  var sal   =parseFloat(document.getElementById("salarioFuncionario").value)||0;
  var enc   =parseFloat(document.getElementById("encargosFuncionario").value)||0;
  if(!nome||!funcao||sal<=0){alert("Preencha todos os campos!");return;}
  funcionarios.push({nome:nome,funcao:funcao,salario:sal,encargos:enc,custoTotal:sal*(1+enc/100)});
  salvar("funcionarios",funcionarios); renderFuncionarios();
  document.getElementById("nomeFuncionario").value="";
  document.getElementById("funcaoFuncionario").value="";
  document.getElementById("salarioFuncionario").value="";
  document.getElementById("encargosFuncionario").value="";
}

function renderFuncionarios() {
  var total=0; for(var i=0;i<funcionarios.length;i++) total+=funcionarios[i].custoTotal;
  var html="";
  for(var i=0;i<funcionarios.length;i++){
    var f=funcionarios[i];
    html+='<div style="padding:8px 0;border-bottom:1px solid #eee;">'
    +'<strong>'+f.nome+'</strong> - '+f.funcao+'<br/>'
    +'<span style="color:#1a73e8;font-weight:bold">R$ '+f.salario.toFixed(2)+' +'+f.encargos+'% = R$ '+f.custoTotal.toFixed(2)+'</span> '
    +'<span onclick="funcionarios.splice('+i+',1);salvar(\'funcionarios\',funcionarios);renderFuncionarios()" style="color:red;cursor:pointer;font-size:0.8rem">remover</span>'
    +'</div>';
  }
  document.getElementById("listaFuncionarios").innerHTML='<div class="card">'+(html||"<p>Nenhum funcionario.</p>")+'</div>';
  document.getElementById("totalFolha").innerHTML='<div class="card" style="background:#1a73e8;color:white;text-align:center;"><strong>Folha: R$ '+total.toFixed(2)+'</strong></div>';
}

// =========================================================
// EDIÇÃO DE MÊS EM LANÇAMENTOS ANTIGOS
// =========================================================
function mostrarEditMesLanc(idx) {
  var el = document.getElementById("editMesLanc_"+idx);
  if (el) el.style.display = (el.style.display === "none" ? "block" : "none");
}
function salvarMesLanc(idx) {
  var inp = document.getElementById("inputMes_"+idx);
  if (!inp || !inp.value) { alert("Selecione um mês."); return; }
  lancamentos[idx].mes = inp.value;
  salvar("lancamentos", lancamentos);
  renderFinanceiro();
  try { renderProlabore(); } catch(e){}
  try { atualizarDashboard(); } catch(e){}
}
function _htmlHistoricoAntigoEditavel() {
  var semMes = [];
  lancamentos.forEach(function(l, i) { if (!l.mes) semMes.push({l:l, i:i}); });
  if (!semMes.length) return "";
  var r = _resumoLista(semMes.map(function(x){return x.l;}));
  var itensHtml = "";
  semMes.forEach(function(item) {
    var l = item.l; var idx = item.i;
    var cor = l.tipo==="entrada" ? "green" : l.tipo==="folha" ? "#8e24aa" : "red";
    var pref = l.tipo==="entrada" ? "(+)" : l.tipo==="folha" ? "(F)" : "(-)";
    itensHtml += '<div style="padding:8px 0;border-bottom:1px solid #eee">'
      +'<div style="display:flex;justify-content:space-between;align-items:center">'
      +'<span style="color:'+cor+'"><strong>'+pref+'</strong> '+l.desc+' — R$ '+l.valor.toFixed(2)+'</span>'
      +'<span onclick="mostrarEditMesLanc('+idx+')" style="cursor:pointer;font-size:0.78rem;color:#1a73e8;white-space:nowrap;margin-left:8px">📅 definir mês</span>'
      +'</div>'
      +'<div id="editMesLanc_'+idx+'" style="display:none;margin-top:6px">'
      +'<input type="month" id="inputMes_'+idx+'" style="padding:6px;border:1px solid #ddd;border-radius:6px;margin-right:6px;font-size:0.9rem"/>'
      +'<button onclick="salvarMesLanc('+idx+')" style="padding:6px 14px;font-size:0.85rem">Salvar</button>'
      +'</div>'
      +'</div>';
  });
  return '<details style="margin-top:8px"><summary style="cursor:pointer;padding:10px 12px;background:#fff3e0;border-radius:8px;font-weight:bold;list-style:none;display:flex;justify-content:space-between;align-items:center"><span>📁 Histórico Antigo <span style="font-size:0.75rem;color:#888;font-weight:normal">(sem mês definido)</span></span><span style="color:#fb8c00">'+semMes.length+' lançamento(s)</span></summary>'
    +'<div style="padding:10px 12px;background:#fafafa;border-radius:0 0 8px 8px;font-size:0.9rem">'
    +'<p style="font-size:0.78rem;color:#888;margin-bottom:8px">Clique em <strong>📅 definir mês</strong> em cada item para classificá-lo no mês correto.</p>'
    +itensHtml
    +'<hr style="margin:8px 0"/>'
    +'<p style="color:green;margin:2px 0">Entradas: <strong>R$ '+r.e.toFixed(2)+'</strong></p>'
    +'<p style="color:red;margin:2px 0">Saídas: <strong>R$ '+r.s.toFixed(2)+'</strong></p>'
    +'<p style="color:#8e24aa;margin:2px 0">Folha: <strong>R$ '+r.f.toFixed(2)+'</strong></p>'
    +'</div></details>';
}
// =========================================================

// =========================================================
// HELPERS DE MÊS
// =========================================================
function getMesAtivo() {
  var d = new Date();
  return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2);
}
function getMesLabel(mes) {
  if (!mes) return "Histórico Antigo";
  var nomes = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
  var p = mes.split("-");
  return nomes[parseInt(p[1], 10) - 1] + " " + p[0];
}
function getLancsMes(mes) {
  return lancamentos.filter(function(l) { return (l.mes || "") === mes; });
}
function _getMesesHistorico() {
  var atual = getMesAtivo();
  var set = {};
  lancamentos.forEach(function(l) {
    var m = l.mes || "";
    if (m !== atual) set[m] = true;
  });
  return Object.keys(set).sort().reverse();
}
function _resumoLista(lista) {
  var e = 0, s = 0, f = 0;
  lista.forEach(function(l) {
    if (l.tipo === "entrada") e += l.valor;
    else if (l.tipo === "folha") f += l.valor;
    else s += l.valor;
  });
  return {e: e, s: s, f: f, saldo: e - s - f};
}
function _htmlPastaHistorico(mes, lista, mostrarItens) {
  if (!lista.length) return "";
  var r = _resumoLista(lista);
  var label = getMesLabel(mes);
  var itensHtml = "";
  if (mostrarItens) {
    lista.forEach(function(l) {
      var cor = l.tipo === "entrada" ? "green" : l.tipo === "folha" ? "#8e24aa" : "red";
      var pref = l.tipo === "entrada" ? "(+)" : l.tipo === "folha" ? "(F)" : "(-)";
      itensHtml += '<p style="color:'+cor+';margin:4px 0">'+pref+' '+l.desc+' — <strong>R$ '+l.valor.toFixed(2)+'</strong></p>';
    });
  }
  return '<details style="margin-top:8px"><summary style="cursor:pointer;padding:10px 12px;background:#f0f4ff;border-radius:8px;font-weight:bold;list-style:none;display:flex;justify-content:space-between;align-items:center"><span>📁 '+label+'</span><span style="color:'+(r.saldo>=0?"#1a73e8":"red")+'">Saldo R$ '+r.saldo.toFixed(2)+'</span></summary>'
    +'<div style="padding:10px 12px;background:#fafafa;border-radius:0 0 8px 8px;font-size:0.9rem">'
    +itensHtml
    +(itensHtml?'<hr style="margin:8px 0"/>':'')
    +'<p style="color:green;margin:2px 0">Entradas: <strong>R$ '+r.e.toFixed(2)+'</strong></p>'
    +'<p style="color:red;margin:2px 0">Saídas: <strong>R$ '+r.s.toFixed(2)+'</strong></p>'
    +'<p style="color:#8e24aa;margin:2px 0">Folha: <strong>R$ '+r.f.toFixed(2)+'</strong></p>'
    +'</div></details>';
}
// =========================================================

function telaFinanceiro() {
  var somenteLeitura = !podeEditar("financeiro");
  var podeVerMarketing = (usuarioAtual && (usuarioAtual.perfil==="master" || usuarioAtual.perfil==="financeiro"));
  var html = '<h2>Financeiro <span style="font-size:0.8rem;color:#888;font-weight:normal">'+getMesLabel(getMesAtivo())+'</span></h2>';
  if (podeVerMarketing) {
    html += '<div style="margin-bottom:16px">'
      +'<button onclick="abrirAbaMarketingFinanceiro()" style="background:linear-gradient(135deg,#e91e63,#c2185b);color:white;border:none;border-radius:12px;padding:12px 20px;font-size:0.9rem;font-weight:700;cursor:pointer;width:100%;box-shadow:0 4px 12px rgba(233,30,99,0.3)">📣 Ver Painel de Marketing</button>'
      +'</div>';
  }
  if(somenteLeitura){
    html += '<div class="card" style="background:#fff8e1;border-left:4px solid #fb8c00"><p style="margin:0;font-size:0.85rem">🔒 <strong>Modo somente-leitura.</strong> Seu perfil pode visualizar o financeiro, mas não pode adicionar ou editar lançamentos.</p></div>';
  } else {
    html += '<div class="card">'
      +'<label>Tipo</label>'
      +'<select id="tipoLanc"><option value="entrada">Entrada</option><option value="saida">Saida</option><option value="folha">Folha</option></select>'
      +'<label>Descricao</label><input type="text" id="descLanc" placeholder="Ex: Pagamento obra"/>'
      +'<label>Valor (R$)</label><input type="number" id="valorLanc" placeholder="0.00"/>'
      +'<button onclick="adicionarLancamento()">Adicionar Lançamento</button>'
      +'</div>';
  }
  html += '<div id="listaLancamentos"></div><div id="resumoFinanceiro"></div>';
  html += '<div id="historicoFinanceiro"></div>';
  return html;
}

function abrirAbaMarketingFinanceiro() {
  var conteudo = document.getElementById("conteudo");
  var conteudoInterno = document.getElementById("conteudo-interno");
  if (!conteudo || !conteudoInterno) return;
  conteudo.style.display = "block";
  document.querySelectorAll(".pagina").forEach(function(p){ p.classList.remove("ativa"); });
  conteudoInterno.innerHTML = '<div class="card"><p>Carregando dados de marketing...</p></div>';

  var mes = getMesAtivo();
  var ano = mes.split("-")[0];
  var mesNum = mes.split("-")[1];

  Promise.all([
    db.collection("leads").where("ano","==",ano).where("mes","==",mesNum).get(),
    db.collection("campanhas").where("ano","==",ano).where("mes","==",mesNum).get()
  ]).then(function(results) {
    var leadsSnap = results[0];
    var campSnap  = results[1];

    var leads = []; leadsSnap.forEach(function(d){ leads.push(d.data()); });
    var camps = []; campSnap.forEach(function(d){ camps.push(d.data()); });

    var totalLeads    = leads.length;
    var leadsNovos    = leads.filter(function(l){ return l.status==="Novo"; }).length;
    var leadsContato  = leads.filter(function(l){ return l.status==="Em Contato"; }).length;
    var leadsOrc      = leads.filter(function(l){ return l.status==="Orçamento Enviado"; }).length;
    var leadsFechados = leads.filter(function(l){ return l.status==="Fechado"; }).length;
    var leadsPerdidos = leads.filter(function(l){ return l.status==="Perdido"; }).length;
    var taxaConv      = totalLeads > 0 ? ((leadsFechados/totalLeads)*100).toFixed(1) : "0.0";

    var totalInvest = 0;
    camps.forEach(function(c){ totalInvest += parseFloat(c.valorInvestido||0); });
    var totalLeadsCamp = 0;
    camps.forEach(function(c){ totalLeadsCamp += parseInt(c.leadsGerados||0); });
    var custoMedio = totalLeadsCamp > 0 ? (totalInvest/totalLeadsCamp).toFixed(2) : "0.00";

    // Melhor canal por leads gerados
    var porCanal = {};
    camps.forEach(function(c){
      var canal = c.canal || "Outro";
      porCanal[canal] = (porCanal[canal]||0) + parseInt(c.leadsGerados||0);
    });
    var melhorCanal = "—";
    var melhorQtd   = 0;
    Object.keys(porCanal).forEach(function(k){
      if (porCanal[k] > melhorQtd) { melhorQtd = porCanal[k]; melhorCanal = k; }
    });

    // Lucro líquido do mês (baseado em lançamentos)
    var d = _calcularSobraProlabore();
    var lucroLiquido = d.sobra > 0 ? d.sobra : 0;
    var participacaoMkt = lucroLiquido * 0.10;

    // Pipeline visual
    var pipelineTotal = leadsNovos + leadsContato + leadsOrc + leadsFechados;
    function barPipeline(label, qtd, cor) {
      var pct = pipelineTotal > 0 ? Math.round((qtd/pipelineTotal)*100) : 0;
      return '<div style="margin-bottom:12px">'
        +'<div style="display:flex;justify-content:space-between;font-size:0.82rem;margin-bottom:4px">'
        +'<span style="font-weight:600;color:#374151">'+label+'</span>'
        +'<span style="font-weight:700;color:'+cor+'">'+qtd+'</span>'
        +'</div>'
        +'<div style="background:#E5E7EB;border-radius:6px;height:10px;overflow:hidden">'
        +'<div style="background:'+cor+';height:100%;border-radius:6px;width:'+pct+'%;transition:width 0.4s"></div>'
        +'</div>'
        +'</div>';
    }

    var html = '<div style="padding:0 0 8px">'
      +'<div style="display:flex;align-items:center;gap:10px;margin-bottom:16px">'
      +'<button onclick="abrirModulo(\'financeiro\')" style="background:#F3F4F6;color:#374151;border:none;border-radius:10px;padding:8px 14px;font-size:0.8rem;font-weight:700;cursor:pointer">← Voltar</button>'
      +'<h2 style="margin:0;color:#e91e63;font-size:1.1rem">📣 Marketing — '+getMesLabel(mes)+'</h2>'
      +'</div>'

      // Card 1 — Leads
      +'<div class="card" style="border-left:4px solid #e91e63">'
      +'<h3 style="color:#e91e63;margin-bottom:12px">📊 Leads do Mês</h3>'
      +'<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">'
      +'<div style="background:#fce4ec;border-radius:10px;padding:12px;text-align:center"><div style="font-size:0.7rem;color:#888;text-transform:uppercase;font-weight:600">Total de Leads</div><div style="font-size:1.8rem;font-weight:900;color:#e91e63">'+totalLeads+'</div></div>'
      +'<div style="background:#e8f5e9;border-radius:10px;padding:12px;text-align:center"><div style="font-size:0.7rem;color:#888;text-transform:uppercase;font-weight:600">Fechados</div><div style="font-size:1.8rem;font-weight:900;color:#16a34a">'+leadsFechados+'</div></div>'
      +'<div style="background:#fce8e6;border-radius:10px;padding:12px;text-align:center"><div style="font-size:0.7rem;color:#888;text-transform:uppercase;font-weight:600">Perdidos</div><div style="font-size:1.8rem;font-weight:900;color:#dc2626">'+leadsPerdidos+'</div></div>'
      +'<div style="background:#e8f0fe;border-radius:10px;padding:12px;text-align:center"><div style="font-size:0.7rem;color:#888;text-transform:uppercase;font-weight:600">Taxa de Conversão</div><div style="font-size:1.8rem;font-weight:900;color:#1a73e8">'+taxaConv+'%</div></div>'
      +'</div></div>'

      // Card 2 — Campanhas
      +'<div class="card" style="border-left:4px solid #1a73e8">'
      +'<h3 style="color:#1a73e8;margin-bottom:12px">💰 Investimento em Campanhas</h3>'
      +'<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">'
      +'<div style="background:#e8f0fe;border-radius:10px;padding:12px;text-align:center"><div style="font-size:0.7rem;color:#888;text-transform:uppercase;font-weight:600">Total Investido</div><div style="font-size:1.2rem;font-weight:900;color:#1a73e8">R$ '+totalInvest.toFixed(2)+'</div></div>'
      +'<div style="background:#EFF6FF;border-radius:10px;padding:12px;text-align:center"><div style="font-size:0.7rem;color:#888;text-transform:uppercase;font-weight:600">Custo por Lead</div><div style="font-size:1.2rem;font-weight:900;color:#1a73e8">R$ '+custoMedio+'</div></div>'
      +'</div>'
      +'<div style="margin-top:10px;background:#f0f9ff;border-radius:10px;padding:12px;text-align:center"><div style="font-size:0.7rem;color:#888;text-transform:uppercase;font-weight:600">Melhor Canal</div><div style="font-size:1rem;font-weight:800;color:#1a73e8;margin-top:4px">'+melhorCanal+(melhorQtd>0?' ('+melhorQtd+' leads)':'')+'</div></div>'
      +'</div>'

      // Card 3 — Pipeline
      +'<div class="card" style="border-left:4px solid #fb8c00">'
      +'<h3 style="color:#fb8c00;margin-bottom:12px">🔄 Pipeline de Vendas</h3>'
      +barPipeline("Novo",leadsNovos,"#9CA3AF")
      +barPipeline("Em Contato",leadsContato,"#1a73e8")
      +barPipeline("Orçamento Enviado",leadsOrc,"#fb8c00")
      +barPipeline("Fechado",leadsFechados,"#16a34a")
      +'<div style="font-size:0.75rem;color:#9CA3AF;margin-top:4px">'+leadsPerdidos+' lead(s) perdido(s) fora do pipeline ativo</div>'
      +'</div>'

      // Card 4 — Participação
      +'<div class="card" style="border-left:4px solid #7c3aed;background:linear-gradient(135deg,#faf5ff,#f3e8ff)">'
      +'<h3 style="color:#7c3aed;margin-bottom:12px">💜 Participação do Sócio Marketing</h3>'
      +'<div style="margin-bottom:8px;font-size:0.9rem"><span style="color:#6B7280">Lucro líquido do mês:</span> <strong style="color:#1F2937">R$ '+lucroLiquido.toFixed(2)+'</strong></div>'
      +'<div style="margin-bottom:8px;font-size:0.9rem"><span style="color:#6B7280">Participação (10%):</span> <strong style="color:#7c3aed;font-size:1.1rem">R$ '+participacaoMkt.toFixed(2)+'</strong></div>'
      +'<div style="background:#fce4ec;border-radius:10px;padding:10px;margin-top:10px;border-left:3px solid #e91e63">'
      +'<p style="margin:0;font-size:0.82rem;color:#c2185b;font-weight:600">⚠️ Atenção: descontar R$ '+participacaoMkt.toFixed(2)+' na distribuição de lucro dos sócios.</p>'
      +'</div></div>'
      +'</div>';

    conteudoInterno.innerHTML = html;
    window.scrollTo(0,0);
  }).catch(function(err){
    conteudoInterno.innerHTML = '<div class="card"><h2>Erro ao carregar marketing</h2><p>'+(err && err.message ? err.message : err)+'</p></div>';
  });
}

function adicionarLancamento() {
  if(!podeEditar("financeiro")){ alert("Seu perfil não pode adicionar lançamentos no financeiro."); return; }
  var tipo =document.getElementById("tipoLanc").value;
  var desc =document.getElementById("descLanc").value;
  var valor=parseFloat(document.getElementById("valorLanc").value)||0;
  if(!desc||valor<=0){alert("Preencha todos os campos!");return;}
  lancamentos.push({tipo:tipo, desc:desc, valor:valor, mes:getMesAtivo()});
  salvar("lancamentos",lancamentos); renderFinanceiro();
  document.getElementById("descLanc").value="";
  document.getElementById("valorLanc").value="";
}

function renderFinanceiro() {
  var mesAtual = getMesAtivo();
  var lista = getLancsMes(mesAtual);
  var r = _resumoLista(lista);
  var html = "";
  for (var i = 0; i < lancamentos.length; i++) {
    if ((lancamentos[i].mes || "") !== mesAtual) continue;
    var l = lancamentos[i]; var idx = i;
    var rotulo, cor;
    if(l.tipo==="entrada"){ rotulo="(+) "+l.desc; cor="green"; }
    else if(l.tipo==="folha"){ rotulo="(F) "+l.desc; cor="#8e24aa"; }
    else { rotulo="(-) "+l.desc; cor="red"; }
    html += '<div style="padding:8px 0;border-bottom:1px solid #eee;">'
      +'<strong>'+rotulo+'</strong><br/>'
      +'<span style="color:'+cor+';font-weight:bold">R$ '+l.valor.toFixed(2)+'</span> '
      +(podeEditar("financeiro")?'<span onclick="lancamentos.splice('+idx+',1);salvar(\'lancamentos\',lancamentos);renderFinanceiro()" style="color:red;cursor:pointer;font-size:0.8rem">remover</span>':'')
      +'</div>';
  }
  document.getElementById("listaLancamentos").innerHTML='<div class="card">'+(html||"<p>Nenhum lançamento neste mês.</p>")+'</div>';
  document.getElementById("resumoFinanceiro").innerHTML='<div class="card">'
    +'<p style="color:green"><strong>Entradas: R$ '+r.e.toFixed(2)+'</strong></p>'
    +'<p style="color:red;margin-top:8px"><strong>Saídas: R$ '+r.s.toFixed(2)+'</strong></p>'
    +'<p style="color:#8e24aa;margin-top:8px"><strong>Folha: R$ '+r.f.toFixed(2)+'</strong></p>'
    +'<hr/><p style="font-size:1.3rem;color:'+(r.saldo>=0?"#1a73e8":"red")+'"><strong>Saldo: R$ '+r.saldo.toFixed(2)+'</strong></p>'
    +'</div>';
  // Histórico de meses passados
  var mesesHist = _getMesesHistorico();
  var histHtml = "";
  var temHistorico = mesesHist.some(function(m){ return m !== ""; });
  var temAntigo = lancamentos.some(function(l){ return !l.mes; });
  if (temHistorico || temAntigo) {
    histHtml += '<h3 style="margin-top:20px;color:#555">📂 Histórico</h3>';
    mesesHist.forEach(function(m) {
      if (m === "") return; // Histórico antigo tratado separadamente abaixo
      histHtml += _htmlPastaHistorico(m, getLancsMes(m), true);
    });
    histHtml += _htmlHistoricoAntigoEditavel();
  }
  var el = document.getElementById("historicoFinanceiro");
  if (el) el.innerHTML = histHtml;
}

function _migrarConfigSocios() {
  if (!configSocios || typeof configSocios !== "object") {
    configSocios = {configurado:false, socios:[]};
    return;
  }
  if (Array.isArray(configSocios.socios)) {
    if (typeof configSocios.configurado !== "boolean") configSocios.configurado = configSocios.socios.length > 0;
    return;
  }
  var pl1 = configSocios.proLabore1 != null ? configSocios.proLabore1 : 2000;
  var pl2 = configSocios.proLabore2 != null ? configSocios.proLabore2 : 2000;
  var perc1 = configSocios.percLucro1 != null ? configSocios.percLucro1 : 50;
  var lista = [
    {nome: configSocios.nomeSocio1 || "", proLabore: pl1, percLucro: perc1},
    {nome: configSocios.nomeSocio2 || "", proLabore: pl2, percLucro: 100 - perc1}
  ];
  var configurado = !!(configSocios.nomeSocio1 || configSocios.nomeSocio2);
  configSocios = {configurado: configurado, socios: lista};
}

function telaProlabore() {
  window._editandoSocios = false;
  window._sociosTemp = null;
  return '<h2>Lucro e Pró-labore <span style="font-size:0.8rem;color:#888;font-weight:normal">'+getMesLabel(getMesAtivo())+'</span></h2><div id="prolaboreContent"></div><div id="historicoProlabore"></div>';
}

function _calcularSobraProlabore() {
  var entradas=0,saidas=0,folhaLanc=0,totalCustosP=0,maoObraCusto=0,totalFolha=0;
  var totalMoSocios=0; // MO dos sócios → entra como faturamento (lucro a dividir)
  var mesAtivo = getMesAtivo();
  var lancMes = getLancsMes(mesAtivo);
  for(var i=0;i<lancMes.length;i++){
    var l=lancMes[i];
    if(l.tipo==="entrada") entradas+=l.valor;
    else if(l.tipo==="folha") folhaLanc+=l.valor;
    else saidas+=l.valor;
  }
  // Filtra custos apenas do mês ativo — evita MO de meses anteriores aparecerem
  for(var i=0;i<custos.length;i++) {
    var c=custos[i];
    if (c.data && mesAtivo && !c.data.startsWith(mesAtivo)) continue;
    if(c.tipo === "Mao de Obra") {
      var ep = c.executadoPor || "funcionario";
      if(ep === "funcionario") {
        maoObraCusto += c.valor; // custo real da empresa
      } else {
        totalMoSocios += c.valor; // faturamento dos sócios → vai para lucro a dividir
      }
    } else {
      totalCustosP += c.valor;
    }
  }
  // MO dos sócios NÃO é somada ao faturamento — o pagamento do cliente já entra como "entrada" real,
  // evitando dupla contagem. A MO dos sócios é apenas rastreada para referência.
  for(var i=0;i<funcionarios.length;i++) totalFolha+=funcionarios[i].custoTotal;
  totalFolha += folhaLanc;
  if (totalFolha < maoObraCusto) totalFolha = maoObraCusto;
  var outras=saidas-totalCustosP; if(outras<0) outras=0;
  var sobra=entradas-(totalCustosP+totalFolha+outras);
  return {entradas:entradas, totalCustosP:totalCustosP, totalFolha:totalFolha, outras:outras, sobra:sobra,
          maoObraCusto:maoObraCusto, totalMoSocios:totalMoSocios,
          folhaReal:funcionarios.reduce(function(a,f){return a+(f.custoTotal||0);},0)+folhaLanc};
}

function _renderResultadoSocios(sobra) {
  var socios = (configSocios && configSocios.socios) ? configSocios.socios : [];
  var n = socios.length;
  if (!n) return '';
  var prolabore = []; var totalProlabore = 0;
  if (sobra > 0) {
    var fatia = sobra / n;
    for (var i=0;i<n;i++) {
      var pl = socios[i].proLabore || 0;
      var p = Math.min(fatia, pl);
      prolabore.push(p);
      totalProlabore += p;
    }
  } else {
    for (var i=0;i<n;i++) prolabore.push(0);
  }
  var lucro = sobra - totalProlabore; if (lucro < 0) lucro = 0;
  var totalPL = 0;
  for (var i=0;i<n;i++) totalPL += (socios[i].proLabore||0);

  var htmlPL = '<div class="card resultado" style="background:#f0f7ff">'
    +'<h3>Pró-labore (limite total: R$ '+totalPL.toFixed(2)+')</h3>';
  for (var i=0;i<n;i++) {
    htmlPL += '<p style="'+(i>0?'margin-top:6px':'')+'"><strong>'+(socios[i].nome||("Sócio "+(i+1)))+':</strong> <span style="color:#1a73e8;font-weight:bold">R$ '+prolabore[i].toFixed(2)+'</span> <span style="font-size:0.78rem;color:#888">(limite R$ '+(socios[i].proLabore||0).toFixed(2)+')</span></p>';
  }
  htmlPL += '</div>';

  var htmlLucro = '<div class="card resultado" style="background:#e8f5e9">'
    +'<h3>Lucro distribuído: R$ '+lucro.toFixed(2)+'</h3>';
  var luc = [];
  for (var i=0;i<n;i++) {
    var perc = socios[i].percLucro || 0;
    var v = lucro * perc / 100;
    luc.push(v);
    htmlLucro += '<p style="'+(i>0?'margin-top:6px':'')+'"><strong>'+(socios[i].nome||("Sócio "+(i+1)))+' ('+perc+'%):</strong> <span style="color:#2e7d32;font-weight:bold">R$ '+v.toFixed(2)+'</span></p>';
  }
  htmlLucro += '</div>';

  var htmlTotal = '<div class="card resultado" style="background:#fff8e1">'
    +'<h3>Total a receber por sócio</h3>';
  for (var i=0;i<n;i++) {
    var t = prolabore[i] + luc[i];
    htmlTotal += '<p style="'+(i>0?'margin-top:6px;':'')+'font-size:1.05rem"><strong>'+(socios[i].nome||("Sócio "+(i+1)))+':</strong> <span style="color:#1a73e8;font-weight:bold">R$ '+t.toFixed(2)+'</span></p>';
  }
  htmlTotal += '</div>';

  return htmlPL + htmlLucro + htmlTotal;
}

function renderProlabore() {
  _migrarConfigSocios();
  var cont = document.getElementById("prolaboreContent");
  if (!cont) return;
  var d = _calcularSobraProlabore();
  var podeEdit = podeEditar("prolabore");
  var corSobra = d.sobra >= 0 ? "#1a73e8" : "red";
  var html = '';
  if (!podeEdit) {
    html += '<div class="card" style="background:#fff8e1;border-left:4px solid #fb8c00"><p style="margin:0;font-size:0.85rem">🔒 <strong>Modo somente-leitura.</strong> Seu perfil pode visualizar, mas não pode editar.</p></div>';
  }
  var avisoMao = "";
  if (d.maoObraCusto > 0) {
    if (d.folhaReal >= d.maoObraCusto) {
      avisoMao = '<p style="font-size:0.75rem;color:#888;margin-top:4px">↳ M.O. funcionários orçada (R$ '+d.maoObraCusto.toFixed(2)+') já paga via folha — não duplicada.</p>';
    } else if (d.folhaReal > 0) {
      avisoMao = '<p style="font-size:0.75rem;color:#888;margin-top:4px">↳ M.O. func. orçada R$ '+d.maoObraCusto.toFixed(2)+' | folha paga R$ '+d.folhaReal.toFixed(2)+' (usado o maior).</p>';
    } else {
      avisoMao = '<p style="font-size:0.75rem;color:#888;margin-top:4px">↳ Inclui R$ '+d.maoObraCusto.toFixed(2)+' de M.O. de funcionários (estimativa do orçamento).</p>';
    }
  }
  // Nota de MO dos sócios — apenas informativa, não somada ao faturamento
  var notaMoSocios = d.totalMoSocios > 0
    ? '<p style="font-size:0.75rem;color:#888;margin-top:2px">↳ M.O. dos sócios registrada: R$ '+d.totalMoSocios.toFixed(2)+' (já inclusa no faturamento recebido — não duplicada)</p>'
    : '';

  html += '<div class="card" style="background:#f0f7ff;">'
    +'<h3>Dados Automáticos</h3><hr/>'
    +'<p>Faturamento: <strong style="color:green">R$ '+d.entradas.toFixed(2)+'</strong></p>'
    +notaMoSocios
    +'<p>Custos de Obra: <strong style="color:red">R$ '+d.totalCustosP.toFixed(2)+'</strong></p>'
    +'<p>Folha / M.O. Funcionários: <strong style="color:red">R$ '+d.totalFolha.toFixed(2)+'</strong></p>'
    +avisoMao
    +'<p>Outras Saídas: <strong style="color:red">R$ '+d.outras.toFixed(2)+'</strong></p>'
    +'<hr/><p style="font-size:1.05rem;color:'+corSobra+'"><strong>Sobra para distribuir: R$ '+d.sobra.toFixed(2)+'</strong></p>'
    +'</div>';

  var mostrarForm = podeEdit && (!configSocios.configurado || window._editandoSocios);
  if (mostrarForm) {
    if (!window._sociosTemp) {
      window._sociosTemp = (configSocios.socios && configSocios.socios.length)
        ? JSON.parse(JSON.stringify(configSocios.socios))
        : [{nome:"",proLabore:2000,percLucro:50},{nome:"",proLabore:2000,percLucro:50}];
    }
    html += '<div class="card">'
      +'<h3>Configuração dos Sócios</h3>'
      +'<div id="listaSocios"></div>'
      +'<button onclick="adicionarSocio()" style="background:#43a047;margin-top:8px">+ Adicionar Sócio</button>'
      +'<button onclick="salvarConfigSocios()" style="background:#1a73e8;margin-top:8px">💾 Salvar e Calcular</button>';
    if (configSocios.configurado) {
      html += '<button onclick="cancelarEdicaoSocios()" style="background:#888;margin-top:8px">Cancelar</button>';
    }
    html += '<p style="font-size:0.78rem;color:#666;margin-top:8px">A sobra é dividida igualmente entre os sócios até completar o pró-labore de cada um. O que restar é distribuído como lucro pelos percentuais.</p>'
      +'</div>';
  } else if (configSocios.configurado) {
    html += _renderResultadoSocios(d.sobra);
    if (podeEdit) {
      html += '<div style="text-align:center;margin-top:12px"><button onclick="iniciarEdicaoSocios()" style="background:#fb8c00">✏️ Editar Configuração dos Sócios</button></div>';
    }
  }
  cont.innerHTML = html;
  if (mostrarForm) renderListaSocios();
  // Histórico de meses passados
  var mesesHist = _getMesesHistorico();
  var histHtml = "";
  var temHistorico = mesesHist.some(function(m){ return m !== ""; });
  var temAntigo = lancamentos.some(function(l){ return !l.mes; });
  if (temHistorico || temAntigo) {
    histHtml += '<h3 style="margin-top:20px;color:#555">📂 Histórico</h3>';
    mesesHist.forEach(function(m) {
      if (m === "") return;
      var lancM = getLancsMes(m);
      var r = _resumoLista(lancM);
      var label = getMesLabel(m);
      histHtml += '<details style="margin-top:8px"><summary style="cursor:pointer;padding:10px 12px;background:#f0f4ff;border-radius:8px;font-weight:bold;list-style:none;display:flex;justify-content:space-between;align-items:center"><span>📁 '+label+'</span><span style="color:'+(r.saldo>=0?"#1a73e8":"red")+'">Saldo R$ '+r.saldo.toFixed(2)+'</span></summary>'
        +'<div style="padding:10px 12px;background:#fafafa;border-radius:0 0 8px 8px;font-size:0.9rem">'
        +'<p style="color:green;margin:2px 0">Faturamento (entradas): <strong>R$ '+r.e.toFixed(2)+'</strong></p>'
        +'<p style="color:red;margin:2px 0">Saídas: <strong>R$ '+r.s.toFixed(2)+'</strong></p>'
        +'<p style="color:#8e24aa;margin:2px 0">Folha: <strong>R$ '+r.f.toFixed(2)+'</strong></p>'
        +'<hr style="margin:8px 0"/>'
        +'<p style="font-size:0.78rem;color:#aaa">Obs: custos de obra não são separados por mês.</p>'
        +'</div></details>';
    });
    histHtml += _htmlHistoricoAntigoEditavel();
  }
  var elHist = document.getElementById("historicoProlabore");
  if (elHist) elHist.innerHTML = histHtml;
}

function renderListaSocios() {
  var el = document.getElementById("listaSocios");
  if (!el) return;
  var lista = window._sociosTemp || [];
  var html = '';
  for (var i=0;i<lista.length;i++) {
    var s = lista[i];
    html += '<div style="border:1px solid #eee;border-radius:8px;padding:10px;margin-top:8px;background:#fafafa">'
      +'<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><strong style="color:#1a73e8">Sócio '+(i+1)+'</strong>'
      +(lista.length>1?'<span onclick="removerSocio('+i+')" style="color:red;cursor:pointer;font-size:0.85rem">🗑️ remover</span>':'')
      +'</div>'
      +'<label style="font-size:0.8rem">Nome</label><input type="text" placeholder="Nome do sócio" value="'+(s.nome||"")+'" oninput="window._sociosTemp['+i+'].nome=this.value" style="width:100%;padding:8px;border:1px solid #ddd;border-radius:6px;font-size:0.9rem;margin-bottom:6px"/>'
      +'<label style="font-size:0.8rem">Pró-labore (R$)</label><input type="text" inputmode="decimal" placeholder="2000" value="'+(s.proLabore!=null?s.proLabore:"")+'" oninput="window._sociosTemp['+i+'].proLabore=_parseDec(this.value)" style="width:100%;padding:8px;border:1px solid #ddd;border-radius:6px;font-size:0.9rem;margin-bottom:6px"/>'
      +'<label style="font-size:0.8rem">% no Lucro</label><input type="text" inputmode="decimal" placeholder="50" value="'+(s.percLucro!=null?s.percLucro:"")+'" oninput="window._sociosTemp['+i+'].percLucro=_parseDec(this.value)" style="width:100%;padding:8px;border:1px solid #ddd;border-radius:6px;font-size:0.9rem"/>'
      +'</div>';
  }
  el.innerHTML = html;
}

function adicionarSocio() {
  if (!window._sociosTemp) window._sociosTemp = [];
  window._sociosTemp.push({nome:"",proLabore:2000,percLucro:0});
  renderListaSocios();
}

function removerSocio(i) {
  if (!window._sociosTemp || window._sociosTemp.length<=1) { alert("É preciso ter pelo menos um sócio."); return; }
  if (!confirm("Remover este sócio?")) return;
  window._sociosTemp.splice(i,1);
  renderListaSocios();
}

function iniciarEdicaoSocios() {
  if (!podeEditar("prolabore")) { alert("Seu perfil não pode editar."); return; }
  window._editandoSocios = true;
  window._sociosTemp = JSON.parse(JSON.stringify(configSocios.socios||[]));
  renderProlabore();
}

function cancelarEdicaoSocios() {
  window._editandoSocios = false;
  window._sociosTemp = null;
  renderProlabore();
}

function salvarConfigSocios() {
  if (!podeEditar("prolabore")) { alert("Seu perfil não pode editar."); return; }
  var lista = window._sociosTemp || [];
  if (!lista.length) { alert("Adicione pelo menos um sócio."); return; }
  var totalPerc = 0;
  for (var i=0;i<lista.length;i++) {
    var s = lista[i];
    if (!s.nome || !String(s.nome).trim()) { alert("Preencha o nome do Sócio "+(i+1)+"."); return; }
    s.proLabore = _parseDec(s.proLabore);
    s.percLucro = _parseDec(s.percLucro);
    totalPerc += s.percLucro;
  }
  if (Math.abs(totalPerc - 100) > 0.01) {
    if (!confirm("A soma dos percentuais de lucro está em "+totalPerc.toFixed(2)+"% (o ideal é 100%). Deseja salvar mesmo assim?")) return;
  }
  configSocios = {configurado: true, socios: JSON.parse(JSON.stringify(lista))};
  salvar("configSocios", configSocios);
  window._editandoSocios = false;
  window._sociosTemp = null;
  renderProlabore();
}

function gerarPDF() {
  var o = window._orcAtual;
  if(!o){alert("Gere um orcamento primeiro!");return;}
  var numOrc   = document.getElementById("numOrc").value||"PC-001";
  var cliente  = document.getElementById("cliente").value||"";
  var endereco = document.getElementById("enderecoObra").value||"";
  var descServ = document.getElementById("descServico").value||"";
  var prazo    = document.getElementById("prazo").value||"__ dias uteis";
  var garantia = document.getElementById("garantia").value||"__ meses";
  var margem   = parseFloat(document.getElementById("margem").value)||25;
  var percEnt  = parseFloat(document.getElementById("percEntrada").value)||50;
  var base     = o.subMat+o.subMao+o.taxaAdm+o.extras;
  var total    = base*(1+margem/100);
  var entrada  = total*(percEnt/100);
  var hoje     = new Date().toLocaleDateString("pt-BR");

  // Valores que NAO sao mostrados ao cliente sao embutidos na mao de obra:
  // Taxa Administrativa (10%), Extras (frete/EPI/outros) e Margem de Lucro
  var lucro         = total - base;
  var ocultos       = o.taxaAdm + o.extras + lucro;
  var subMaoExibido = o.subMao + ocultos;
  var multiplicador = (o.subMao > 0) ? (subMaoExibido / o.subMao) : 1;

  var linhasMat="";
  for(var i=0;i<materiais.length;i++){
    var m=materiais[i];
    if(m.desc) linhasMat+='<tr><td>'+m.desc+'</td><td style="text-align:center">'+m.unid+'</td><td style="text-align:center">'+m.qtd+'</td><td style="text-align:right">R$ '+m.unit.toFixed(2)+'</td><td style="text-align:right">R$ '+(m.qtd*m.unit).toFixed(2)+'</td></tr>';
  }
  var linhasMao="";
  if (o.subMao > 0) {
    for(var i=0;i<maoDeObra.length;i++){
      var s=maoDeObra[i];
      if(s.desc) {
        var unitAj  = s.unit * multiplicador;
        var totalAj = s.qtd  * unitAj;
        linhasMao+='<tr><td>'+s.desc+'</td><td style="text-align:center">'+s.unid+'</td><td style="text-align:center">'+s.qtd+'</td><td style="text-align:right">R$ '+unitAj.toFixed(2)+'</td><td style="text-align:right">R$ '+totalAj.toFixed(2)+'</td></tr>';
      }
    }
  } else if (ocultos > 0) {
    linhasMao+='<tr><td>Mao de obra e servicos</td><td style="text-align:center">vb</td><td style="text-align:center">1</td><td style="text-align:right">R$ '+ocultos.toFixed(2)+'</td><td style="text-align:right">R$ '+ocultos.toFixed(2)+'</td></tr>';
  }
  var html='<!DOCTYPE html><html><head><meta charset="UTF-8"/><title>Proposta '+numOrc+'</title>'
  +'<style>*{box-sizing:border-box;margin:0;padding:0;font-family:Arial,sans-serif}body{padding:24px;color:#222;font-size:0.85rem}.topo{display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #1a73e8;padding-bottom:12px;margin-bottom:16px}.empresa{font-size:1.3rem;font-weight:bold;color:#1a73e8}.subtitulo{font-size:0.8rem;color:#555}.titulo-proposta{text-align:center;font-size:1.1rem;font-weight:bold;background:#1a73e8;color:white;padding:8px;margin-bottom:16px}.secao{background:#1a73e8;color:white;padding:6px 10px;font-weight:bold;margin:14px 0 6px 0;font-size:0.85rem}.bloco{border:1px solid #ddd;padding:10px;margin-bottom:4px}.linha{display:flex;gap:20px;margin-bottom:4px}.campo label{font-size:0.75rem;color:#888}.campo p{font-weight:bold;border-bottom:1px solid #ddd;min-width:150px;padding-bottom:2px}table{width:100%;border-collapse:collapse;margin-bottom:4px}th{background:#1a73e8;color:white;padding:7px;text-align:left;font-size:0.8rem}td{padding:6px 7px;border-bottom:1px solid #eee;font-size:0.8rem}.subtotal td{background:#e8f0fe;font-weight:bold}.opcao1 td{background:#1a73e8;color:white;font-weight:bold;padding:8px}.opcao2 td{background:#e8f0fe;font-weight:bold;padding:8px}.cond{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px}.cond div{border:1px solid #ddd;padding:8px}.cond label{font-size:0.75rem;color:#888;display:block}.cond p{font-weight:bold}.obs{border:1px solid #ddd;padding:10px;font-size:0.8rem;color:#555;margin-bottom:12px}.assinatura{display:flex;justify-content:space-between;margin-top:20px}.assinatura div{text-align:center;width:45%}.assinatura .linha-ass{border-top:1px solid #333;margin-bottom:6px}.rodape{text-align:center;font-size:0.75rem;color:#888;margin-top:16px;border-top:1px solid #eee;padding-top:8px}@media print{.btn-print{display:none}}</style></head><body>'
  +'<div class="topo"><div><div class="empresa">A.D.C. INSTALACOES</div><div class="subtitulo">Servicos Eletricos e Construcao Civil</div></div><div style="text-align:right"><div style="font-size:0.8rem;color:#555">Nr da Proposta: <strong>'+numOrc+'</strong></div><div style="font-size:0.8rem;color:#555">Data: <strong>'+hoje+'</strong></div></div></div>'
  +'<div class="titulo-proposta">PROPOSTA COMERCIAL — SERVICOS ELETRICOS</div>'
  +'<div class="secao">DADOS DO CLIENTE</div><div class="bloco"><div class="linha"><div class="campo"><label>Cliente/Empresa</label><p>'+cliente+'</p></div><div class="campo"><label>Endereco da Obra</label><p>'+endereco+'</p></div></div></div>'
  +'<div class="secao">DESCRICAO DO SERVICO</div><div class="bloco"><p style="font-size:0.85rem">'+(descServ||"—")+'</p></div>'
  +'<div class="secao">MATERIAIS</div><table><tr><th>Descricao</th><th style="text-align:center">Unid.</th><th style="text-align:center">Qtd.</th><th style="text-align:right">Unit. (R$)</th><th style="text-align:right">Total (R$)</th></tr>'+linhasMat+'<tr class="subtotal"><td colspan="4">SUBTOTAL — MATERIAIS</td><td style="text-align:right">R$ '+o.subMat.toFixed(2)+'</td></tr></table>'
  +'<div class="secao">MAO DE OBRA</div><table><tr><th>Descricao</th><th style="text-align:center">Unid.</th><th style="text-align:center">Qtd.</th><th style="text-align:right">Unit. (R$)</th><th style="text-align:right">Total (R$)</th></tr>'+linhasMao+'<tr class="subtotal"><td colspan="4">SUBTOTAL — MAO DE OBRA</td><td style="text-align:right">R$ '+subMaoExibido.toFixed(2)+'</td></tr></table>'
  +'<div class="secao">OPCOES DE CONTRATACAO</div><table><tr><th>Opcao</th><th>Incluso</th><th style="text-align:right">Valor (R$)</th></tr><tr class="opcao1"><td>OPCAO 1 — COM MATERIAIS</td><td>Materiais + Mao de obra</td><td style="text-align:right">R$ '+total.toFixed(2)+'</td></tr><tr class="opcao2"><td>OPCAO 2 — SO MAO DE OBRA</td><td>Cliente fornece material</td><td style="text-align:right">R$ '+subMaoExibido.toFixed(2)+'</td></tr></table>'
  +'<div class="secao">CONDICOES COMERCIAIS</div><div class="cond"><div><label>Pagamento</label><p>'+percEnt+'% entrada + restante na conclusao</p></div><div><label>Entrada</label><p>R$ '+entrada.toFixed(2)+'</p></div><div><label>Prazo</label><p>'+prazo+'</p></div><div><label>Garantia</label><p>'+garantia+'</p></div><div><label>Validade</label><p>15 dias</p></div><div><label>Normas</label><p>NR-10 | NR-12 | ABNT NBR 5410</p></div></div>'
  +'<div class="secao">OBSERVACOES</div><div class="obs">• Este orcamento nao inclui obras civis ou servicos nao descritos acima.<br/>• Eventuais alteracoes no escopo serao objeto de aditivo contratual.</div>'
  +'<div class="assinatura"><div><div class="linha-ass"></div><p>A.D.C. Instalacoes — Responsavel Tecnico</p></div><div><div class="linha-ass"></div><p>Cliente / Contratante</p><p style="margin-top:6px;font-size:0.8rem;color:#888">Data: ___/___/______</p></div></div>'
  +'<div class="rodape">A.D.C. Instalacoes | Proposta gerada em '+hoje+' | Valida por 15 dias</div>'
  +'<div style="text-align:center;margin-top:16px"><button class="btn-print" onclick="window.print()" style="padding:12px 30px;background:#1a73e8;color:white;border:none;border-radius:8px;font-size:1rem;cursor:pointer;margin-right:10px">Imprimir / Salvar PDF</button><button class="btn-print" onclick="window.close()" style="padding:12px 20px;background:#888;color:white;border:none;border-radius:8px;font-size:1rem;cursor:pointer">Fechar</button></div>'
  +'</body></html>';
  var win=window.open("","_blank");
  win.document.write(html);
  win.document.close();
}

var graficoObrasInstance = null;

function atualizarDashboard() {
  // Cards financeiros: dados do mês atual (baseado nos lançamentos do mês)
  var mesAtual = getMesAtivo();
  var mesLabel = getMesLabel(mesAtual);
  var lancMes = getLancsMes(mesAtual);
  var rMes = _resumoLista(lancMes);

  var obrasAtivas  = obras.filter(function(o){ return o.status==="andamento"; }).length;
  var obrasConcl   = obras.filter(function(o){ return o.status==="concluida"; }).length;
  var obrasAguard  = obras.filter(function(o){ return o.status==="aguardando"; }).length;

  var dadosCards = [
    {icon:"💰", label:"Entradas — "+mesLabel,   valor:"R$ "+rMes.e.toFixed(2),                               cor:"#1a73e8"},
    {icon:"📉", label:"Saídas — "+mesLabel,      valor:"R$ "+(rMes.s+rMes.f).toFixed(2),                     cor:"#e53935"},
    {icon:"💼", label:"Saldo — "+mesLabel,        valor:"R$ "+rMes.saldo.toFixed(2),                          cor: rMes.saldo >= 0 ? "#43a047" : "#e53935"},
    {icon:"🏗️", label:"Obras Ativas",             valor:obrasAtivas+" obra(s)",                               cor:"#fb8c00"}
  ];

  var htmlCards="";
  dadosCards.forEach(function(c){
    htmlCards+='<div style="background:white;border-radius:12px;padding:16px;box-shadow:0 2px 8px rgba(0,0,0,0.08);border-left:4px solid '+c.cor+'">'
      +'<div style="font-size:1.4rem">'+c.icon+'</div>'
      +'<div style="font-size:0.8rem;color:#888;margin:4px 0">'+c.label+'</div>'
      +'<div style="font-size:1.2rem;font-weight:bold;color:'+c.cor+'">'+c.valor+'</div>'
      +'</div>';
  });
  document.getElementById("cards-financeiros").innerHTML = htmlCards;

  // Lembrete de agenda na tela inicial (sempre atualizado)
  var lembreteEl = document.getElementById("lembrete-agenda");
  if (lembreteEl && typeof lembreteAgendaDashboard === "function") {
    lembreteEl.innerHTML = lembreteAgendaDashboard();
  }

  // cards de status de obras
  document.getElementById("cards-obras").innerHTML =
    '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-bottom:16px">'
    +'<div style="background:#fff8e1;border-radius:10px;padding:12px;text-align:center"><div style="font-size:0.72rem;color:#888">Aguardando</div><div style="font-weight:bold;color:#fb8c00;font-size:1.3rem">'+obrasAguard+'</div></div>'
    +'<div style="background:#e8f0fe;border-radius:10px;padding:12px;text-align:center"><div style="font-size:0.72rem;color:#888">Em Andamento</div><div style="font-weight:bold;color:#1a73e8;font-size:1.3rem">'+obrasAtivas+'</div></div>'
    +'<div style="background:#e6f4ea;border-radius:10px;padding:12px;text-align:center"><div style="font-size:0.72rem;color:#888">Concluidas</div><div style="font-weight:bold;color:#43a047;font-size:1.3rem">'+obrasConcl+'</div></div>'
    +'</div>'
    + renderObrasResumoDash();

  // grafico
  var nomesObras   = obras.map(function(o){ return o.nome; });
  var valoresObras = obras.map(function(o){ return parseFloat(o.valorContrato||0); });
  var custosObras  = obras.map(function(o){ return custoTotalDaObra(o); });

  if(graficoObrasInstance) graficoObrasInstance.destroy();
  var ctx = document.getElementById("graficoObras").getContext("2d");
  graficoObrasInstance = new Chart(ctx,{
    type:"bar",
    data:{
      labels: nomesObras.length ? nomesObras : ["Nenhuma obra"],
      datasets:[
        {label:"Contrato (R$)", data:valoresObras, backgroundColor:"#1a73e8"},
        {label:"Custos (R$)",   data:custosObras,  backgroundColor:"#e53935"}
      ]
    },
    options:{responsive:true,plugins:{legend:{position:"top"}},scales:{y:{beginAtZero:true}}}
  });
}

function renderObrasResumoDash() {
  if(!obras.length) return '<p style="color:#aaa;text-align:center;padding:10px">Nenhuma obra cadastrada.</p>';
  var cores  = {aguardando:"#fb8c00", andamento:"#1a73e8", concluida:"#43a047", cancelada:"#e53935"};
  var labels = {aguardando:"⏳ Aguardando", andamento:"🔄 Em Andamento", concluida:"✅ Concluida", cancelada:"❌ Cancelada"};
  var html="";
  obras.forEach(function(o){
    var cor       = cores[o.status]||"#888";
    var label     = labels[o.status]||o.status;
    var custoObra = custoTotalDaObra(o);
    var lucro     = (o.valorFinal>0?o.valorFinal:o.valorContrato) - custoObra;
    html+='<div style="background:white;border-radius:12px;padding:14px;box-shadow:0 2px 8px rgba(0,0,0,0.08);margin-bottom:10px;border-top:3px solid '+cor+'">'
      +'<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">'
      +'<strong style="font-size:0.95rem">'+o.nome+'</strong>'
      +'<span style="background:'+cor+';color:white;border-radius:10px;padding:2px 10px;font-size:0.75rem">'+label+'</span>'
      +'</div>'
      +'<div style="font-size:0.8rem;color:#888;margin-bottom:8px">👤 '+o.cliente+' | 📋 '+o.orc+'</div>'
      +'<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;text-align:center">'
      +'<div style="background:#e8f0fe;border-radius:8px;padding:6px"><div style="font-size:0.68rem;color:#888">Contrato</div><div style="font-weight:bold;color:#1a73e8;font-size:0.82rem">R$ '+parseFloat(o.valorContrato||0).toFixed(2)+'</div></div>'
      +'<div style="background:#fce8e6;border-radius:8px;padding:6px"><div style="font-size:0.68rem;color:#888">Custos</div><div style="font-weight:bold;color:#e53935;font-size:0.82rem">R$ '+custoObra.toFixed(2)+'</div></div>'
      +'<div style="background:#e6f4ea;border-radius:8px;padding:6px"><div style="font-size:0.68rem;color:#888">Lucro</div><div style="font-weight:bold;color:#43a047;font-size:0.82rem">R$ '+lucro.toFixed(2)+'</div></div>'
      +'</div></div>';
  });
  return html;
}

// =========================================================
// EVOLUÇÃO ANUAL — visão mês a mês
// =========================================================
var _graficoEvolucao = null;

function telaEvolucao() {
  window._anoEvolucao = window._anoEvolucao || new Date().getFullYear();
  return '<h2>Evolução Anual</h2><div id="evolucaoContent"></div>';
}

function _getAnosEvolucao() {
  var set = {}; set[new Date().getFullYear()] = true;
  lancamentos.forEach(function(l){ if(l.mes) set[l.mes.split("-")[0]] = true; });
  return Object.keys(set).map(Number).sort().reverse();
}

function selecionarAnoEvolucao(ano) {
  window._anoEvolucao = ano;
  renderEvolucao();
}

function renderEvolucao() {
  var cont = document.getElementById("evolucaoContent");
  if (!cont) return;
  var anoSel = window._anoEvolucao || new Date().getFullYear();
  var anos = _getAnosEvolucao();
  var nomesMeses = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];
  var nomesMesesFull = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];

  // Seletor de ano
  var htmlAnos = '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px">';
  anos.forEach(function(a){
    var ativo = a === anoSel;
    htmlAnos += '<button onclick="selecionarAnoEvolucao('+a+')" style="padding:6px 18px;border-radius:20px;border:2px solid '+(ativo?'#1a73e8':'#ddd')+';background:'+(ativo?'#1a73e8':'white')+';color:'+(ativo?'white':'#555')+';font-weight:bold;font-size:0.9rem;cursor:pointer">'+a+'</button>';
  });
  htmlAnos += '</div>';

  // Dados por mês
  var dadosMeses = [];
  for (var m = 1; m <= 12; m++) {
    var chave = anoSel + "-" + ("0"+m).slice(-2);
    var lista = getLancsMes(chave);
    var r = _resumoLista(lista);
    dadosMeses.push(r);
  }

  // Variações mês a mês
  var htmlCards = '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:16px">';
  dadosMeses.forEach(function(r, idx) {
    var prev = idx > 0 ? dadosMeses[idx-1] : null;
    var vazio = r.e === 0 && r.s === 0 && r.f === 0;
    var deltaSaldo = prev ? r.saldo - prev.saldo : null;
    var seta = "";
    if (deltaSaldo !== null && !vazio) {
      seta = deltaSaldo > 0
        ? '<span style="color:#43a047;font-size:0.75rem">▲ R$ '+Math.abs(deltaSaldo).toFixed(0)+'</span>'
        : deltaSaldo < 0
          ? '<span style="color:#e53935;font-size:0.75rem">▼ R$ '+Math.abs(deltaSaldo).toFixed(0)+'</span>'
          : '<span style="color:#888;font-size:0.75rem">= igual</span>';
    }
    var bg = vazio ? '#f9f9f9' : (r.saldo >= 0 ? '#f0f7ff' : '#fff4f4');
    var corSaldo = r.saldo >= 0 ? '#1a73e8' : '#e53935';
    htmlCards += '<div style="background:'+bg+';border-radius:12px;padding:12px;border-top:3px solid '+(vazio?'#eee':corSaldo)+'">'
      +'<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">'
      +'<strong style="font-size:0.85rem;color:#333">'+nomesMesesFull[idx]+'</strong>'+seta
      +'</div>'
      +(vazio
        ? '<p style="font-size:0.78rem;color:#bbb;margin:0">Sem lançamentos</p>'
        : '<p style="font-size:0.78rem;color:green;margin:2px 0">Entradas: <strong>R$ '+r.e.toFixed(2)+'</strong></p>'
          +'<p style="font-size:0.78rem;color:red;margin:2px 0">Saídas: <strong>R$ '+r.s.toFixed(2)+'</strong></p>'
          +'<p style="font-size:0.78rem;color:#8e24aa;margin:2px 0">Folha: <strong>R$ '+r.f.toFixed(2)+'</strong></p>'
          +'<p style="font-size:0.78rem;color:'+corSaldo+';margin-top:4px"><strong>Saldo: R$ '+r.saldo.toFixed(2)+'</strong></p>'
      )
      +'</div>';
  });
  htmlCards += '</div>';

  // Totais do ano
  var totE=0,totS=0,totF=0,totSaldo=0;
  dadosMeses.forEach(function(r){ totE+=r.e; totS+=r.s; totF+=r.f; totSaldo+=r.saldo; });
  var htmlTotais = '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:16px">'
    +'<div style="background:#e8f5e9;border-radius:12px;padding:12px;text-align:center"><div style="font-size:0.72rem;color:#888">Total Entradas '+anoSel+'</div><div style="font-weight:bold;color:#43a047;font-size:1.05rem">R$ '+totE.toFixed(2)+'</div></div>'
    +'<div style="background:#fce8e6;border-radius:12px;padding:12px;text-align:center"><div style="font-size:0.72rem;color:#888">Total Saídas '+anoSel+'</div><div style="font-weight:bold;color:#e53935;font-size:1.05rem">R$ '+(totS+totF).toFixed(2)+'</div></div>'
    +'<div style="background:'+(totSaldo>=0?'#e8f0fe':'#fff4f4')+';border-radius:12px;padding:12px;text-align:center;grid-column:1/-1"><div style="font-size:0.72rem;color:#888">Saldo do Ano '+anoSel+'</div><div style="font-weight:bold;color:'+(totSaldo>=0?'#1a73e8':'#e53935')+';font-size:1.2rem">R$ '+totSaldo.toFixed(2)+'</div></div>'
    +'</div>';

  cont.innerHTML = htmlAnos
    + htmlTotais
    + '<canvas id="graficoEvolucao" height="180"></canvas>'
    + htmlCards;

  // Gráfico
  if (_graficoEvolucao) { _graficoEvolucao.destroy(); _graficoEvolucao = null; }
  var ctx2 = document.getElementById("graficoEvolucao");
  if (ctx2) {
    _graficoEvolucao = new Chart(ctx2.getContext("2d"), {
      type: "bar",
      data: {
        labels: nomesMeses,
        datasets: [
          {label:"Entradas", data: dadosMeses.map(function(r){return r.e;}),       backgroundColor:"rgba(26,115,232,0.7)"},
          {label:"Saídas+Folha", data: dadosMeses.map(function(r){return r.s+r.f;}), backgroundColor:"rgba(229,57,53,0.7)"},
          {label:"Saldo",    data: dadosMeses.map(function(r){return r.saldo;}),   type:"line", borderColor:"#43a047", backgroundColor:"transparent", borderWidth:2, pointRadius:3, tension:0.3}
        ]
      },
      options:{responsive:true, plugins:{legend:{position:"top"}}, scales:{y:{beginAtZero:false}}}
    });
  }
}
// =========================================================

function telaClientes() {
  return '<h2>Clientes</h2>'
  +'<div class="card">'
  +'<label>Nome / Empresa</label><input type="text" id="nomeCliente" placeholder="Ex: Joao Silva"/>'
  +'<label>CPF / CNPJ</label><input type="text" id="docCliente" placeholder="Ex: 000.000.000-00"/>'
  +'<label>Telefone</label><input type="text" id="telCliente" placeholder="Ex: (11) 99999-9999"/>'
  +'<label>Endereco</label><input type="text" id="endCliente" placeholder="Ex: Rua das Flores, 123"/>'
  +'<label>E-mail</label><input type="text" id="emailCliente" placeholder="Ex: joao@email.com"/>'
  +'<button onclick="adicionarCliente()">Cadastrar Cliente</button>'
  +'</div>'
  +'<div class="card" style="margin-bottom:8px"><input type="text" id="buscaCliente" placeholder="🔍 Buscar cliente..." oninput="renderClientes()" style="width:100%;padding:10px;border:1px solid #ddd;border-radius:8px;font-size:0.95rem"/></div>'
  +'<div id="listaClientes"></div>';
}

function adicionarCliente() {
  var nome =document.getElementById("nomeCliente").value;
  var doc  =document.getElementById("docCliente").value;
  var tel  =document.getElementById("telCliente").value;
  var end  =document.getElementById("endCliente").value;
  var email=document.getElementById("emailCliente").value;
  if(!nome){alert("Informe o nome do cliente!");return;}
  clientes.push({nome:nome,doc:doc,tel:tel,end:end,email:email,orcamentos:[]});
  salvar("clientes",clientes); renderClientes();
  document.getElementById("nomeCliente").value="";
  document.getElementById("docCliente").value="";
  document.getElementById("telCliente").value="";
  document.getElementById("endCliente").value="";
  document.getElementById("emailCliente").value="";
}

function renderClientes() {
  var el=document.getElementById("listaClientes");
  if(!el) return;
  var busca=(document.getElementById("buscaCliente").value||"").toLowerCase();
  var lista=clientes.filter(function(c){ return c.nome.toLowerCase().includes(busca); });
  if(!lista.length){el.innerHTML='<p style="color:#888;padding:12px">Nenhum cliente encontrado.</p>';return;}
  var html="";
  lista.forEach(function(c,idx){
    var totalFat=0,totalCusto=0,totalLucro=0,linhasOrc="";
    if(c.orcamentos&&c.orcamentos.length){
      c.orcamentos.forEach(function(o){
        totalFat+=parseFloat(o.valorTotal||0);
        totalCusto+=parseFloat(o.custoObra||0);
        totalLucro+=parseFloat(o.lucro||0);
        var sCor=o.status==="aprovado"?"#43a047":o.status==="recusado"?"#e53935":"#fb8c00";
        var sLbl=o.status==="aprovado"?"Aprovado":o.status==="recusado"?"Recusado":"Pendente";
        linhasOrc+='<tr><td>'+o.numOrc+'</td><td>R$ '+parseFloat(o.valorTotal||0).toFixed(2)+'</td><td>R$ '+parseFloat(o.custoObra||0).toFixed(2)+'</td><td style="color:#43a047;font-weight:bold">R$ '+parseFloat(o.lucro||0).toFixed(2)+'</td><td><span style="background:'+sCor+';color:white;border-radius:12px;padding:2px 8px;font-size:0.75rem">'+sLbl+'</span> <span onclick="removerOrcamentoCliente('+idx+',\''+o.numOrc+'\')" style="color:red;cursor:pointer;font-size:0.75rem">✕</span></td></tr>';
      });
    }
    html+='<div style="background:white;border-radius:12px;padding:16px;box-shadow:0 2px 8px rgba(0,0,0,0.08);margin-bottom:12px;border-left:4px solid #1a73e8">'
      +'<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:8px"><div><strong style="font-size:1rem">'+c.nome+'</strong><br/><span style="font-size:0.8rem;color:#888">'+(c.doc||"")+'</span></div><span onclick="removerCliente('+idx+')" style="color:red;cursor:pointer">🗑️</span></div>'
      +'<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:0.82rem;color:#555;margin-bottom:10px"><div>📞 '+(c.tel||"—")+'</div><div>✉️ '+(c.email||"—")+'</div><div>📍 '+(c.end||"—")+'</div></div>'
      +'<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;text-align:center;margin-bottom:10px"><div style="background:#e8f0fe;border-radius:8px;padding:8px"><div style="font-size:0.7rem;color:#888">Faturado</div><div style="font-weight:bold;color:#1a73e8;font-size:0.9rem">R$ '+totalFat.toFixed(2)+'</div></div><div style="background:#fce8e6;border-radius:8px;padding:8px"><div style="font-size:0.7rem;color:#888">Custo</div><div style="font-weight:bold;color:#e53935;font-size:0.9rem">R$ '+totalCusto.toFixed(2)+'</div></div><div style="background:#e6f4ea;border-radius:8px;padding:8px"><div style="font-size:0.7rem;color:#888">Lucro</div><div style="font-weight:bold;color:#43a047;font-size:0.9rem">R$ '+totalLucro.toFixed(2)+'</div></div></div>'
      +(c.orcamentos&&c.orcamentos.length?'<table style="width:100%;border-collapse:collapse;font-size:0.8rem"><tr style="background:#f5f5f5"><th style="padding:6px;text-align:left">Orcamento</th><th>Valor</th><th>Custo</th><th>Lucro</th><th>Status</th></tr>'+linhasOrc+'</table>':'<p style="font-size:0.8rem;color:#aaa">Nenhum orcamento vinculado.</p>')
      +'<button onclick="abrirVincularOrcamento('+idx+')" style="margin-top:10px;background:#1a73e8;font-size:0.82rem;padding:6px 14px">+ Vincular Orcamento</button></div>';
  });
  el.innerHTML = html;
}

function abrirVincularOrcamento(idx) {
  var jaVinc = (clientes[idx].orcamentos||[]).map(function(o){ return o.numOrc; });
  var disponiveis = (orcamentos||[]).filter(function(o){ return jaVinc.indexOf(o.numOrc) === -1; });

  if (!orcamentos || !orcamentos.length) {
    alert("Nenhum orçamento salvo ainda.\n\nVá em Orçamentos, gere um e clique em '💾 Salvar Orçamento' para que ele apareça aqui.");
    return;
  }
  if (!disponiveis.length) {
    alert("Todos os orçamentos salvos já estão vinculados a este cliente.");
    return;
  }

  // Modal de seleção
  var overlay = document.createElement("div");
  overlay.id = "modalVincOrc";
  overlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,0.55);display:flex;align-items:center;justify-content:center;z-index:10000;padding:16px";
  var opts = '<option value="">— Selecione um orçamento salvo —</option>';
  disponiveis.forEach(function(o){
    var v = parseFloat(o.valorTotal||0).toFixed(2);
    opts += '<option value="'+o.numOrc+'">'+o.numOrc+' — '+(o.cliente||"sem cliente")+' — R$ '+v+'</option>';
  });
  overlay.innerHTML =
    '<div style="background:white;border-radius:14px;padding:18px;max-width:420px;width:100%;box-shadow:0 10px 40px rgba(0,0,0,0.25)">'
    +'<h3 style="margin:0 0 10px;font-size:1.05rem">Vincular Orçamento a '+clientes[idx].nome+'</h3>'
    +'<label style="font-size:0.85rem;color:#555">Orçamento salvo</label>'
    +'<select id="selVincOrc" style="width:100%;padding:10px;border:1px solid #ddd;border-radius:8px;margin:6px 0 12px;font-size:0.95rem">'+opts+'</select>'
    +'<label style="font-size:0.85rem;color:#555">Status</label>'
    +'<select id="selVincStatus" style="width:100%;padding:10px;border:1px solid #ddd;border-radius:8px;margin:6px 0 14px;font-size:0.95rem">'
    +'<option value="pendente">⏳ Pendente</option>'
    +'<option value="aprovado">✅ Aprovado</option>'
    +'<option value="recusado">❌ Recusado</option>'
    +'</select>'
    +'<div style="display:flex;gap:8px">'
    +'<button onclick="document.getElementById(\'modalVincOrc\').remove()" style="flex:1;background:#e5e7eb;color:#374151">Cancelar</button>'
    +'<button onclick="confirmarVincularOrcamento('+idx+')" style="flex:1;background:#1a73e8">Vincular</button>'
    +'</div>'
    +'</div>';
  document.body.appendChild(overlay);
}

function confirmarVincularOrcamento(idx) {
  var numOrc = document.getElementById("selVincOrc").value;
  var status = document.getElementById("selVincStatus").value || "pendente";
  if (!numOrc) { alert("Selecione um orçamento!"); return; }
  var orc = orcamentos.find(function(o){ return o.numOrc === numOrc; });
  if (!orc) { alert("Orçamento não encontrado."); return; }
  var valorTotal = parseFloat(orc.valorTotal || 0);
  var custoObra  = parseFloat(orc.custoObra || orc.custoTotal || 0);
  var lucro      = valorTotal - custoObra;
  clientes[idx].orcamentos = clientes[idx].orcamentos || [];
  clientes[idx].orcamentos.push({
    numOrc: numOrc, valorTotal: valorTotal, custoObra: custoObra,
    lucro: lucro, status: status
  });
  salvar("clientes", clientes);
  var m = document.getElementById("modalVincOrc"); if(m) m.remove();
  renderClientes();
}

function removerOrcamentoCliente(idxCliente, numOrc) {
  clientes[idxCliente].orcamentos=clientes[idxCliente].orcamentos.filter(function(o){ return o.numOrc!==numOrc; });
  salvar("clientes",clientes); renderClientes();
}

function removerCliente(idx) {
  if(!confirm("Remover cliente "+clientes[idx].nome+"?")) return;
  clientes.splice(idx,1);
  salvar("clientes",clientes); renderClientes();
}

function telaTabelaMateriais() {
  return '<h2>Materiais</h2>'
  +'<div class="card">'
  +'<label>Descricao</label><input type="text" id="descTabMat" placeholder="Ex: Cabo 2.5mm"/>'
  +'<label>Unidade</label><select id="unidTabMat"><option>m</option><option>un</option><option>vb</option><option>kg</option><option>cx</option><option>rolo</option><option>pc</option></select>'
  +'<label>Preco Unitario (R$)</label><input type="number" id="precoTabMat" placeholder="0.00"/>'
  +'<label>Categoria</label><select id="catTabMat"><option>Cabos e Fios</option><option>Eletrodutos</option><option>Quadros e Paineis</option><option>Disjuntores</option><option>Tomadas e Interruptores</option><option>Iluminacao</option><option>Ferragens</option><option>EPI</option><option>Outros</option></select>'
  +'<button onclick="adicionarTabMat()">+ Adicionar Material</button>'
  +'</div>'
  +'<div class="card" style="margin-bottom:8px"><input type="text" id="buscaTabMat" placeholder="🔍 Buscar material..." oninput="renderTabelaMateriais()" style="width:100%;padding:10px;border:1px solid #ddd;border-radius:8px;font-size:0.95rem"/></div>'
  +'<div id="listaTabelaMateriais"></div>';
}

function adicionarTabMat() {
  var desc =document.getElementById("descTabMat").value;
  var unid =document.getElementById("unidTabMat").value;
  var preco=parseFloat(document.getElementById("precoTabMat").value)||0;
  var cat  =document.getElementById("catTabMat").value;
  if(!desc||preco<=0){alert("Preencha descricao e preco!");return;}
  tabelaMateriais.push({desc:desc,unid:unid,preco:preco,cat:cat});
  salvar("tabelaMateriais",tabelaMateriais); renderTabelaMateriais();
  document.getElementById("descTabMat").value="";
  document.getElementById("precoTabMat").value="";
}

function renderTabelaMateriais() {
  var el=document.getElementById("listaTabelaMateriais");
  if(!el) return;
  var busca=(document.getElementById("buscaTabMat").value||"").toLowerCase();
  var lista=tabelaMateriais.filter(function(m){ return m.desc.toLowerCase().includes(busca); });
  if(!lista.length){el.innerHTML='<p style="color:#888;padding:12px">Nenhum material cadastrado.</p>';return;}
  var categorias={};
  lista.forEach(function(m){
    if(!categorias[m.cat]) categorias[m.cat]=[];
    categorias[m.cat].push({m:m,idx:tabelaMateriais.indexOf(m)});
  });
  var html="";
  Object.keys(categorias).forEach(function(cat){
        html+='<div style="background:white;border-radius:12px;padding:16px;box-shadow:0 2px 8px rgba(0,0,0,0.08);margin-bottom:12px"><div style="background:#1a73e8;color:white;border-radius:8px;padding:6px 12px;font-weight:bold;font-size:0.85rem;margin-bottom:10px">📦 '+cat+'</div>';
    categorias[cat].forEach(function(item){
      var m=item.m; var idx=item.idx;
      html+='<div style="display:flex;align-items:center;justify-content:space-between;padding:8px 0;border-bottom:1px solid #f0f0f0"><div style="flex:1"><div style="font-weight:bold;font-size:0.9rem">'+m.desc+'</div><div style="font-size:0.78rem;color:#888">'+m.unid+' | R$ '+m.preco.toFixed(2)+'</div></div><div style="display:flex;gap:8px;align-items:center"><input type="number" value="'+m.preco+'" onchange="editarPrecoMat('+idx+',this.value)" style="width:70px;padding:4px;border:1px solid #ddd;border-radius:6px;font-size:0.85rem;text-align:right"/><span onclick="removerTabMat('+idx+')" style="color:red;cursor:pointer;font-size:1rem">🗑️</span></div></div>';
    });
    html+='</div>';
  });
  el.innerHTML = html;
}

function editarPrecoMat(idx, novoPreco) {
  tabelaMateriais[idx].preco=parseFloat(novoPreco)||0;
  salvar("tabelaMateriais",tabelaMateriais);
}

function removerTabMat(idx) {
  if(!confirm("Remover "+tabelaMateriais[idx].desc+"?")) return;
  tabelaMateriais.splice(idx,1);
  salvar("tabelaMateriais",tabelaMateriais); renderTabelaMateriais();
}

function telaRelatorio() {
  var hoje=new Date();
  var mesAtual=hoje.getFullYear()+"-"+(String(hoje.getMonth()+1).padStart(2,"0"));
  return '<h2>Relatorio Mensal</h2>'
  +'<div class="card"><label>Selecionar Mes</label><input type="month" id="mesSelecionado" value="'+mesAtual+'" onchange="renderRelatorio()"/></div>'
  +'<div id="conteudoRelatorio"></div>';
}

function renderRelatorio() {
  var el=document.getElementById("conteudoRelatorio");
  if(!el) return;
  var mes=document.getElementById("mesSelecionado").value;
  if(!mes) return;
  // Exclui MO dos sócios dos custos — ela entra como faturamento, não despesa
  var custosMes=custos.filter(function(c){
    return c.data&&c.data.startsWith(mes) &&
           !(c.tipo==="Mao de Obra" && c.executadoPor && c.executadoPor!=="funcionario");
  });
  var totalCustoMes=custosMes.reduce(function(s,c){ return s+c.valor; },0);
  var obrasLista=window.obras||[];
  var obrasMes=obrasLista.filter(function(o){ return o.data&&o.data.startsWith(mes); });
  var totalFatMes=obrasMes.reduce(function(s,o){ return s+parseFloat(o.valorContrato||0); },0);
  var lucroMes=totalFatMes-totalCustoMes;
  var abertas   =obrasMes.filter(function(o){ return o.status==="andamento"; }).length;
  var concluidas=obrasMes.filter(function(o){ return o.status==="concluida"; }).length;
  var canceladas=obrasMes.filter(function(o){ return o.status==="cancelada"; }).length;
  var mesFormatado=new Date(mes+"-02").toLocaleDateString("pt-BR",{month:"long",year:"numeric"});
  var html='<div style="background:#1a73e8;color:white;border-radius:12px;padding:12px 16px;margin-bottom:16px;text-align:center"><div style="font-size:0.85rem;opacity:0.85">Periodo</div><div style="font-size:1.1rem;font-weight:bold;text-transform:capitalize">'+mesFormatado+'</div></div>'
  +'<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:16px">'
  +'<div style="background:white;border-radius:12px;padding:14px;box-shadow:0 2px 8px rgba(0,0,0,0.08);border-left:4px solid #1a73e8"><div style="font-size:0.75rem;color:#888">Faturamento</div><div style="font-weight:bold;color:#1a73e8;font-size:1rem">R$ '+totalFatMes.toFixed(2)+'</div></div>'
  +'<div style="background:white;border-radius:12px;padding:14px;box-shadow:0 2px 8px rgba(0,0,0,0.08);border-left:4px solid #e53935"><div style="font-size:0.75rem;color:#888">Custos</div><div style="font-weight:bold;color:#e53935;font-size:1rem">R$ '+totalCustoMes.toFixed(2)+'</div></div>'
  +'<div style="background:white;border-radius:12px;padding:14px;box-shadow:0 2px 8px rgba(0,0,0,0.08);border-left:4px solid #43a047"><div style="font-size:0.75rem;color:#888">Lucro Liquido</div><div style="font-weight:bold;color:#43a047;font-size:1rem">R$ '+lucroMes.toFixed(2)+'</div></div>'
  +'<div style="background:white;border-radius:12px;padding:14px;box-shadow:0 2px 8px rgba(0,0,0,0.08);border-left:4px solid #fb8c00"><div style="font-size:0.75rem;color:#888">Obras no Mes</div><div style="font-weight:bold;color:#fb8c00;font-size:1rem">'+obrasMes.length+' obras</div></div>'
  +'</div>'
  +'<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-bottom:16px">'
  +'<div style="background:#fff8e1;border-radius:10px;padding:10px;text-align:center"><div style="font-size:0.72rem;color:#888">Em Andamento</div><div style="font-weight:bold;color:#fb8c00;font-size:1.1rem">'+abertas+'</div></div>'
  +'<div style="background:#e6f4ea;border-radius:10px;padding:10px;text-align:center"><div style="font-size:0.72rem;color:#888">Concluidas</div><div style="font-weight:bold;color:#43a047;font-size:1.1rem">'+concluidas+'</div></div>'
  +'<div style="background:#fce8e6;border-radius:10px;padding:10px;text-align:center"><div style="font-size:0.72rem;color:#888">Canceladas</div><div style="font-weight:bold;color:#e53935;font-size:1.1rem">'+canceladas+'</div></div>'
  +'</div>';
  var grupos={};
  custosMes.forEach(function(c){ if(!grupos[c.tipo]) grupos[c.tipo]=[]; grupos[c.tipo].push(c); });
  var htmlCustos="";
  if(!custosMes.length){
    htmlCustos='<p style="color:#aaa;font-size:0.85rem">Nenhuma despesa neste mes.</p>';
  } else {
    Object.keys(grupos).forEach(function(tipo){
      var subtotal=grupos[tipo].reduce(function(s,c){ return s+c.valor; },0);
      htmlCustos+='<div style="margin-bottom:8px"><div style="background:#f5f5f5;padding:6px 10px;border-radius:6px;font-size:0.82rem;font-weight:bold;display:flex;justify-content:space-between"><span>'+tipo+'</span><span>R$ '+subtotal.toFixed(2)+'</span></div>';
      grupos[tipo].forEach(function(c){
        htmlCustos+='<div style="padding:4px 10px;font-size:0.8rem;color:#555;display:flex;justify-content:space-between"><span>'+c.desc+' ('+c.obra+')</span><span style="color:#e53935">R$ '+c.valor.toFixed(2)+'</span></div>';
      });
      htmlCustos+='</div>';
    });
  }
  html+='<div style="background:white;border-radius:12px;padding:16px;box-shadow:0 2px 8px rgba(0,0,0,0.08)"><div style="font-weight:bold;color:#1a73e8;margin-bottom:10px">📋 Despesas do Mes</div>'+htmlCustos+'</div>';
  el.innerHTML = html;
}

function telaDiario() {
  var hoje = new Date().toISOString().split("T")[0];
  var clientesOpts = '<option value="">Selecione o cliente...</option>';
  clientes.forEach(function(c){
    clientesOpts += '<option value="'+c.nome+'">'+c.nome+'</option>';
  });
  return '<h2>📓 Diario de Obra</h2>'
  +'<div class="card" style="background:#fff8e1;border-left:4px solid #fb8c00">'
  +'<label style="font-size:0.82rem;color:#fb8c00;font-weight:bold;margin-bottom:4px;display:block">📅 Data do registro</label>'
  +'<input type="date" id="dataDiario" value="'+hoje+'" max="'+hoje+'" onchange="renderDiarioHoje()" style="width:100%;padding:9px 12px;border:1px solid #fde68a;border-radius:8px;font-size:0.95rem;background:#fffde7;color:#333;font-family:inherit"/>'
  +'<p style="font-size:0.75rem;color:#aaa;margin:4px 0 0">Para relançar um dia anterior, basta selecionar a data acima.</p>'
  +'</div>'
  +'<div class="card">'
  +'<label>Cliente</label>'
  +'<select id="clienteDiario" onchange="preencherOrcsDiario()">'+clientesOpts+'</select>'
  +'<label>Orcamento</label>'
  +'<select id="orcDiario"><option value="">Selecione o cliente primeiro...</option></select>'
  +'<label>Anotacoes do Dia</label>'
  +'<textarea id="textoDiario" placeholder="O que foi feito?" style="width:100%;padding:10px;border:1px solid #ddd;border-radius:8px;font-size:0.95rem;min-height:120px;resize:vertical;font-family:inherit"></textarea>'
  +'<label style="margin-top:10px">Fotos do Dia</label>'
  +'<div style="display:flex;gap:10px;margin-bottom:10px">'
  +'<button onclick="document.getElementById(\'fotoCamera\').click()" style="flex:1;background:#1a73e8">📷 Camera</button>'
  +'<button onclick="document.getElementById(\'fotoGaleria\').click()" style="flex:1;background:#43a047">🖼️ Galeria</button>'
  +'</div>'
  +'<input type="file" id="fotoCamera" accept="image/*" capture="environment" multiple style="display:none" onchange="previewFotos(this)"/>'
  +'<input type="file" id="fotoGaleria" accept="image/*" multiple style="display:none" onchange="previewFotos(this)"/>'
  +'<div id="previewFotos" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px"></div>'
  +'</div>'
  +'<div style="display:flex;gap:10px">'
  +'<button onclick="salvarDiarioHoje()" style="flex:1;background:#1a73e8">💾 Salvar</button>'
  +'<button onclick="fecharExpediente()" style="flex:1;background:#e53935">✅ Fechar Expediente</button>'
  +'</div>'
  +'<div id="avisoFechamento" style="display:none;background:#e6f4ea;border-radius:10px;padding:12px;margin-top:10px;text-align:center;color:#43a047;font-weight:bold">✅ Expediente fechado! Registro salvo.</div>'
  +'<div id="diarioHojeVer" style="margin-top:16px"></div>';
}

var fotosDiarioBase64 = [];

function previewFotos(input) {
  var files = Array.from(input.files);
  files.forEach(function(file){
    var reader = new FileReader();
    reader.onload = function(e){
      // Comprime para max 900x900, qualidade 0.65 — mantém tamanho seguro para Firestore
      comprimirFoto(e.target.result, 900, 900, 0.65, function(compressed) {
        fotosDiarioBase64.push(compressed);
        renderPreviewFotos();
      });
    };
    reader.readAsDataURL(file);
  });
}

function renderPreviewFotos() {
  var el = document.getElementById("previewFotos");
  if(!el) return;
  var html="";
  fotosDiarioBase64.forEach(function(src,i){
    html+='<div style="position:relative;display:inline-block">'
      +'<img src="'+src+'" style="width:80px;height:80px;object-fit:cover;border-radius:8px;border:2px solid #1a73e8"/>'
      +'<span onclick="removerFotoPreview('+i+')" style="position:absolute;top:-6px;right:-6px;background:red;color:white;border-radius:50%;width:20px;height:20px;display:flex;align-items:center;justify-content:center;font-size:0.75rem;cursor:pointer">✕</span>'
      +'</div>';
  });
  el.innerHTML = html||'<p style="font-size:0.8rem;color:#aaa">Nenhuma foto.</p>';
}

function removerFotoPreview(idx) {
  fotosDiarioBase64.splice(idx,1);
  renderPreviewFotos();
}

function preencherOrcsDiario() {
  var nome = document.getElementById("clienteDiario").value;
  var el   = document.getElementById("orcDiario");
  var c    = clientes.find(function(x){ return x.nome===nome; });
  var lista = (c && c.orcamentos && c.orcamentos.length) ? c.orcamentos : (orcamentos||[]);
  if(!lista.length){
    el.innerHTML='<option value="">Nenhum orçamento salvo</option>'; return;
  }
  var opts='<option value="">Selecione...</option>';
  lista.forEach(function(o){
    var v = o.valorTotal ? ' — R$ '+parseFloat(o.valorTotal).toFixed(2) : '';
    opts+='<option value="'+o.numOrc+'">'+o.numOrc+v+'</option>';
  });
  el.innerHTML=opts;
}

function salvarDiarioHoje() {
  var cliente = document.getElementById("clienteDiario").value;
  var orc     = document.getElementById("orcDiario").value;
  var texto   = document.getElementById("textoDiario").value.trim();
  if(!cliente||!orc){alert("Selecione cliente e orcamento!");return;}
  if(!texto&&!fotosDiarioBase64.length){alert("Adicione anotacao ou foto!");return;}
  var dataSel = (document.getElementById("dataDiario") && document.getElementById("dataDiario").value) || new Date().toISOString().split("T")[0];
  var reg  = {cliente:cliente, orc:orc, data:dataSel, texto:texto,
              fotos:fotosDiarioBase64.slice(), fechado:false,
              salvoPor: usuarioAtual ? usuarioAtual.nome : ""};
  // Salva como documento individual — sem risco de sobrescrever dados de outro usuário
  salvarEntradaDiario(reg);
  // Atualiza array local (o onSnapshot também vai atualizar, mas antecipa)
  var idx = diario.findIndex(function(d){ return d.data===dataSel&&d.orc===orc; });
  if(idx>=0) diario[idx]=reg; else diario.push(reg);
  // Atualiza registros (pasta da obra) imediatamente — lê Firestore antes de salvar
  db.collection("dados").doc("registros").get().then(function(doc) {
    var regAtual = (doc.exists && doc.data().lista) ? doc.data().lista : registros;
    var idxR = regAtual.findIndex(function(r){ return r.orc===orc; });
    if(idxR<0){
      regAtual.push({cliente:cliente, orc:orc, dias:[reg]});
    } else {
      var dIdx = regAtual[idxR].dias ? regAtual[idxR].dias.findIndex(function(d){ return d.data===dataSel; }) : -1;
      if(!regAtual[idxR].dias) regAtual[idxR].dias = [];
      if(dIdx>=0) regAtual[idxR].dias[dIdx]=reg; else regAtual[idxR].dias.push(reg);
    }
    registros = regAtual;
    salvar("registros", registros);
  }).catch(function() {
    var idxR = registros.findIndex(function(r){ return r.orc===orc; });
    if(idxR<0){ registros.push({cliente:cliente,orc:orc,dias:[reg]}); }
    else {
      if(!registros[idxR].dias) registros[idxR].dias = [];
      var dIdx = registros[idxR].dias.findIndex(function(d){ return d.data===dataSel; });
      if(dIdx>=0) registros[idxR].dias[dIdx]=reg; else registros[idxR].dias.push(reg);
    }
    salvar("registros", registros);
  });
  alert("Anotação salva!");
  renderDiarioHoje();
}

function fecharExpediente() {
  var cliente = document.getElementById("clienteDiario").value;
  var orc     = document.getElementById("orcDiario").value;
  var texto   = document.getElementById("textoDiario").value.trim();
  if(!cliente||!orc){alert("Selecione cliente e orcamento!");return;}
  var dataSel = (document.getElementById("dataDiario") && document.getElementById("dataDiario").value) || new Date().toISOString().split("T")[0];
  var dataFmt = dataSel.split("-").reverse().join("/");
  if(!confirm("Fechar expediente de "+dataFmt+" para "+orc+" - "+cliente+"?")) return;
  var reg  = {cliente:cliente, orc:orc, data:dataSel, texto:texto,
              fotos:fotosDiarioBase64.slice(), fechado:true,
              salvoPor: usuarioAtual ? usuarioAtual.nome : ""};
  // Salva entrada do diário como doc individual
  salvarEntradaDiario(reg);
  // Atualiza array local
  var idx = diario.findIndex(function(d){ return d.data===dataSel&&d.orc===orc; });
  if(idx>=0) diario[idx]=reg; else diario.push(reg);

  // Para registros: lê a versão mais recente do Firestore antes de salvar
  // evita que um usuário sobrescreva os registros do outro
  db.collection("dados").doc("registros").get().then(function(doc) {
    var regAtual = (doc.exists && doc.data().lista) ? doc.data().lista : registros;
    var idxR = regAtual.findIndex(function(r){ return r.orc===orc; });
    if(idxR<0){
      regAtual.push({cliente:cliente, orc:orc, dias:[reg]});
    } else {
      if(!regAtual[idxR].dias) regAtual[idxR].dias = [];
      var dIdx = regAtual[idxR].dias.findIndex(function(d){ return d.data===dataSel; });
      if(dIdx>=0) regAtual[idxR].dias[dIdx]=reg; else regAtual[idxR].dias.push(reg);
    }
    registros = regAtual;
    salvar("registros", registros);
  }).catch(function() {
    // fallback: salva com dados em memória
    var idxR = registros.findIndex(function(r){ return r.orc===orc; });
    if(idxR<0){ registros.push({cliente:cliente,orc:orc,dias:[reg]}); }
    else {
      if(!registros[idxR].dias) registros[idxR].dias = [];
      var dIdx=registros[idxR].dias.findIndex(function(d){ return d.data===dataSel; });
      if(dIdx>=0) registros[idxR].dias[dIdx]=reg; else registros[idxR].dias.push(reg);
    }
    salvar("registros",registros);
  });

  fotosDiarioBase64=[];
  document.getElementById("avisoFechamento").style.display="block";
  renderDiarioHoje();
}

function renderDiarioHoje() {
  var el = document.getElementById("diarioHojeVer");
  if(!el) return;
  var hoje = new Date().toISOString().split("T")[0];
  var dataSel = (document.getElementById("dataDiario") && document.getElementById("dataDiario").value) || hoje;
  var dataFmt = dataSel.split("-").reverse().join("/");
  var ehHoje = dataSel === hoje;
  var lista = diario.filter(function(d){ return d.data===dataSel; });
  var titulo = ehHoje ? '📋 Registros de Hoje' : '📋 Registros de '+dataFmt;
  var semRegistro = ehHoje ? 'Nenhum registro hoje ainda.' : 'Nenhum registro para '+dataFmt+'.';
  if(!lista.length){el.innerHTML='<p style="color:#aaa;font-size:0.85rem;text-align:center">'+semRegistro+'</p>';return;}
  var html='<h3 style="color:#1a73e8;margin-bottom:10px">'+titulo+'</h3>';
  lista.forEach(function(d){
    var cor=d.fechado?"#43a047":"#fb8c00";
    html+='<div style="background:white;border-radius:12px;padding:14px;box-shadow:0 2px 8px rgba(0,0,0,0.08);margin-bottom:10px;border-left:4px solid '+cor+'">'
      +'<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">'
      +'<strong style="color:#1a73e8">'+d.orc+' | '+d.cliente+'</strong>'
      +'<span style="background:'+cor+';color:white;border-radius:10px;padding:2px 10px;font-size:0.75rem">'+(d.fechado?"✅ Fechado":"🔄 Aberto")+'</span>'
      +'</div>'
      +(d.texto?'<p style="font-size:0.85rem;color:#444;margin-bottom:8px">'+d.texto+'</p>':'')
      +(d.fotos&&d.fotos.length?'<div style="display:flex;flex-wrap:wrap;gap:6px">'+d.fotos.map(function(f){return '<img src="'+f+'" style="width:70px;height:70px;object-fit:cover;border-radius:8px"/>';}).join('')+'</div>':'')
      +'</div>';
  });
  el.innerHTML=html;
}

function fecharDiarioMeiaNoite() {
  var hoje = new Date().toISOString().split("T")[0];
  diario.forEach(function(d){
    if(d.data===hoje&&!d.fechado){
      d.fechado=true;
      var idxR=registros.findIndex(function(r){ return r.orc===d.orc; });
      if(idxR<0){ registros.push({cliente:d.cliente,orc:d.orc,dias:[d]}); }
      else {
        var dIdx=registros[idxR].dias.findIndex(function(x){ return x.data===hoje; });
        if(dIdx>=0) registros[idxR].dias[dIdx]=d; else registros[idxR].dias.push(d);
      }
    }
  });
  salvar("diario",diario);
  salvar("registros",registros);
}

setInterval(function(){
  var agora=new Date();
  if(agora.getHours()===0&&agora.getMinutes()===0){ fecharDiarioMeiaNoite(); }
},60000);

function telaRegistros() {
  return '<h2>📁 Registros de Obras</h2>'
  +'<div class="card" style="margin-bottom:8px">'
  +'<input type="text" id="buscaRegistro" placeholder="🔍 Buscar por obra ou cliente..." oninput="renderRegistros()" style="width:100%;padding:10px;border:1px solid #ddd;border-radius:8px;font-size:0.95rem"/>'
  +'</div>'
  +'<div id="listaRegistros"></div>';
}

// Garante que registros ja existentes (so com dias) recebam os dados
// do cliente, do orcamento e da obra a partir das outras colecoes.
// Tambem cria registros para obras antigas que nunca foram registradas.
function sincronizarDadosRegistros() {
  var alterou = false;

  // 1) Cria registros para obras existentes que ainda nao tem um
  (obras||[]).forEach(function(ob){
    if (!ob.orc) return;
    var existe = registros.findIndex(function(r){ return r.orc === ob.orc; });
    if (existe < 0) {
      var c = clientes.find(function(x){ return x.nome === ob.cliente; });
      var oOrc = (orcamentos||[]).find(function(o){ return o.numOrc === ob.orc; });
      if (!oOrc) {
        for (var ci=0; ci<clientes.length && !oOrc; ci++) {
          var orcs = clientes[ci].orcamentos || [];
          oOrc = orcs.find(function(o){ return o.numOrc === ob.orc; });
        }
      }
      registros.push({
        cliente: ob.cliente,
        orc: ob.orc,
        clienteData: c
          ? { nome:c.nome, doc:c.doc||"", tel:c.tel||"", end:c.end||"", email:c.email||"" }
          : { nome:ob.cliente, doc:"", tel:"", end:"", email:"" },
        orcamento: oOrc ? JSON.parse(JSON.stringify(oOrc)) : null,
        obra: JSON.parse(JSON.stringify(ob)),
        dias: []
      });
      alterou = true;
    }
  });

  // 2) Completa dados faltantes em registros ja existentes
  registros.forEach(function(r){
    if (!r.clienteData) {
      var c = clientes.find(function(x){ return x.nome === r.cliente; });
      if (c) {
        r.clienteData = { nome:c.nome, doc:c.doc||"", tel:c.tel||"", end:c.end||"", email:c.email||"" };
        alterou = true;
      } else {
        r.clienteData = { nome:r.cliente, doc:"", tel:"", end:"", email:"" };
        alterou = true;
      }
    }
    if (!r.orcamento) {
      var oOrc = (orcamentos||[]).find(function(o){ return o.numOrc === r.orc; });
      if (!oOrc) {
        for (var ci=0; ci<clientes.length && !oOrc; ci++) {
          var orcs = clientes[ci].orcamentos || [];
          oOrc = orcs.find(function(o){ return o.numOrc === r.orc; });
        }
      }
      if (oOrc) { r.orcamento = JSON.parse(JSON.stringify(oOrc)); alterou = true; }
    }
    if (!r.obra) {
      var ob = (obras||[]).find(function(x){ return x.orc === r.orc; });
      if (ob) { r.obra = JSON.parse(JSON.stringify(ob)); alterou = true; }
    }
    if (!r.dias) { r.dias = []; alterou = true; }
  });
  if (alterou) salvar("registros", registros);
}

function renderRegistros() {
  var el=document.getElementById("listaRegistros");
  if(!el) return;
  sincronizarDadosRegistros();
  var busca=(document.getElementById("buscaRegistro")?document.getElementById("buscaRegistro").value:"").toLowerCase();
  var lista=registros.filter(function(r){ return r.orc.toLowerCase().includes(busca)||r.cliente.toLowerCase().includes(busca); });
  if(!lista.length){el.innerHTML='<p style="color:#aaa;padding:12px">Nenhum registro encontrado.</p>';return;}
  var html="";
  lista.forEach(function(r){
    var idxReg = registros.indexOf(r);
    var qtdDias = r.dias ? r.dias.length : 0;
    var temCli = !!r.clienteData;
    var temOrc = !!r.orcamento;
    var temObra = !!r.obra;

    html+='<div style="background:white;border-radius:14px;padding:16px;box-shadow:0 2px 8px rgba(0,0,0,0.08);margin-bottom:14px;border-left:4px solid #1a73e8">'
      +'<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">'
      +'<div>'
      +'<div style="font-weight:bold;font-size:1.05rem;color:#1a73e8">📁 '+r.cliente+'</div>'
      +'<div style="font-size:0.78rem;color:#888">📋 '+r.orc+(r.obra && r.obra.nome ? ' • '+r.obra.nome : '')+'</div>'
      +'</div>'
      +'<span style="background:#e8f0fe;color:#1a73e8;border-radius:10px;padding:4px 10px;font-size:0.78rem;font-weight:bold">'+qtdDias+' dia(s)</span>'
      +'</div>'
      +'<div style="display:flex;flex-direction:column;gap:6px">';

    if (temCli) {
      html+='<div onclick="abrirArquivoRegistro('+idxReg+',\'cliente\')" style="display:flex;align-items:center;gap:10px;padding:10px;background:#f8fafc;border-radius:8px;cursor:pointer;border:1px solid #e2e8f0">'
        +'<span style="font-size:1.2rem">📄</span>'
        +'<div style="flex:1"><div style="font-weight:bold;font-size:0.88rem;color:#1F2937">Dados do Cliente</div><div style="font-size:0.74rem;color:#888">'+(r.clienteData.nome||r.cliente)+'</div></div>'
        +'<span style="color:#1a73e8;font-size:0.78rem;font-weight:bold">Abrir →</span>'
        +'</div>';
    }
    if (temObra) {
      html+='<div onclick="abrirArquivoRegistro('+idxReg+',\'obra\')" style="display:flex;align-items:center;gap:10px;padding:10px;background:#f8fafc;border-radius:8px;cursor:pointer;border:1px solid #e2e8f0">'
        +'<span style="font-size:1.2rem">📄</span>'
        +'<div style="flex:1"><div style="font-weight:bold;font-size:0.88rem;color:#1F2937">Dados da Obra</div><div style="font-size:0.74rem;color:#888">'+(r.obra.nome||"—")+'</div></div>'
        +'<span style="color:#1a73e8;font-size:0.78rem;font-weight:bold">Abrir →</span>'
        +'</div>';
    }
    if (temOrc) {
      var totalOrc = r.orcamento.total || r.orcamento.valorTotal || 0;
      html+='<div onclick="abrirArquivoRegistro('+idxReg+',\'orcamento\')" style="display:flex;align-items:center;gap:10px;padding:10px;background:#f8fafc;border-radius:8px;cursor:pointer;border:1px solid #e2e8f0">'
        +'<span style="font-size:1.2rem">📄</span>'
        +'<div style="flex:1"><div style="font-weight:bold;font-size:0.88rem;color:#1F2937">Orçamento</div><div style="font-size:0.74rem;color:#888">'+r.orc+(totalOrc?' • R$ '+parseFloat(totalOrc).toFixed(2):'')+'</div></div>'
        +'<span style="color:#1a73e8;font-size:0.78rem;font-weight:bold">Abrir →</span>'
        +'</div>';
    }
    html+='<div onclick="abrirArquivoRegistro('+idxReg+',\'diario\')" style="display:flex;align-items:center;gap:10px;padding:10px;background:#fff8e1;border-radius:8px;cursor:pointer;border:1px solid #fde68a">'
      +'<span style="font-size:1.2rem">📁</span>'
      +'<div style="flex:1"><div style="font-weight:bold;font-size:0.88rem;color:#1F2937">Diário de Obras</div><div style="font-size:0.74rem;color:#888">'+qtdDias+' dia(s) registrados</div></div>'
      +'<span style="color:#fb8c00;font-size:0.78rem;font-weight:bold">Abrir →</span>'
      +'</div>';

    html+='</div></div>';
  });
  el.innerHTML=html;
}

function _linhaRegistro(rotulo, valor) {
  return '<div style="display:flex;justify-content:space-between;gap:10px;padding:8px 10px;background:#f8fafc;border-radius:6px;font-size:0.85rem;margin-bottom:4px">'
    +'<span style="color:#666">'+rotulo+'</span>'
    +'<span style="font-weight:bold;color:#1F2937;text-align:right">'+(valor||"—")+'</span>'
    +'</div>';
}

function _labelStatusObra(s) {
  var labels = { aguardando:"⏳ Aguardando", andamento:"🔄 Em Andamento", concluida:"✅ Concluída", cancelada:"❌ Cancelada" };
  return labels[s]||s||"—";
}

function abrirArquivoRegistro(idxRegistro, tipo) {
  var r = registros[idxRegistro];
  if (!r) return;
  var titulo = "", conteudo = "";

  if (tipo === "cliente") {
    var c = r.clienteData || { nome:r.cliente };
    titulo  = "📄 Dados do Cliente";
    conteudo = _linhaRegistro("Nome", c.nome)
             + _linhaRegistro("Documento (CPF/CNPJ)", c.doc)
             + _linhaRegistro("Telefone", c.tel)
             + _linhaRegistro("E-mail", c.email)
             + _linhaRegistro("Endereço", c.end);
  }
  else if (tipo === "obra") {
    var o = r.obra || {};
    titulo  = "📄 Dados da Obra";
    conteudo = _linhaRegistro("Nome da Obra", o.nome)
             + _linhaRegistro("Cliente", o.cliente)
             + _linhaRegistro("Orçamento Vinculado", o.orc)
             + _linhaRegistro("Valor do Contrato", "R$ "+parseFloat(o.valorContrato||0).toFixed(2))
             + _linhaRegistro("Início", o.inicio?o.inicio.split("-").reverse().join("/"):"—")
             + _linhaRegistro("Término Previsto", o.termino?o.termino.split("-").reverse().join("/"):"—")
             + _linhaRegistro("Status", _labelStatusObra(o.status))
             + (o.valorFinal>0 ? _linhaRegistro("Valor Final Recebido", "R$ "+parseFloat(o.valorFinal).toFixed(2)) : "");
  }
  else if (tipo === "orcamento") {
    var o = r.orcamento || {};
    titulo = "📄 Orçamento "+(o.numOrc||r.orc);
    var matsHtml = (o.materiais||[]).filter(function(m){return m.desc;}).map(function(m){
      return '<tr><td style="padding:4px 6px;border-bottom:1px solid #eee">'+m.desc+'</td><td style="text-align:center">'+m.unid+'</td><td style="text-align:center">'+m.qtd+'</td><td style="text-align:right">R$ '+parseFloat(m.unit||0).toFixed(2)+'</td><td style="text-align:right">R$ '+((m.qtd||0)*(m.unit||0)).toFixed(2)+'</td></tr>';
    }).join("");
    var maoHtml = (o.maoDeObra||[]).filter(function(m){return m.desc;}).map(function(m){
      return '<tr><td style="padding:4px 6px;border-bottom:1px solid #eee">'+m.desc+'</td><td style="text-align:center">'+m.unid+'</td><td style="text-align:center">'+m.qtd+'</td><td style="text-align:right">R$ '+parseFloat(m.unit||0).toFixed(2)+'</td><td style="text-align:right">R$ '+((m.qtd||0)*(m.unit||0)).toFixed(2)+'</td></tr>';
    }).join("");
    var thead = '<tr style="background:#e8f0fe"><th style="padding:4px 6px;text-align:left">Descrição</th><th>Un</th><th>Qtd</th><th style="text-align:right">Unit.</th><th style="text-align:right">Total</th></tr>';
    conteudo = _linhaRegistro("Nº do Orçamento", o.numOrc||r.orc)
             + _linhaRegistro("Cliente", o.cliente||r.cliente)
             + _linhaRegistro("Endereço", o.endereco)
             + _linhaRegistro("Descrição", o.descServ)
             + (matsHtml ? '<div style="margin-top:10px"><div style="font-weight:bold;color:#1a73e8;margin-bottom:4px">Materiais</div><table style="width:100%;border-collapse:collapse;font-size:0.78rem">'+thead+matsHtml+'</table></div>' : '')
             + (maoHtml  ? '<div style="margin-top:10px"><div style="font-weight:bold;color:#1a73e8;margin-bottom:4px">Mão de Obra</div><table style="width:100%;border-collapse:collapse;font-size:0.78rem">'+thead+maoHtml+'</table></div>' : '')
             + '<div style="margin-top:10px;background:#f0f9ff;padding:10px;border-radius:8px">'
               + _linhaRegistro("Subtotal Materiais", "R$ "+parseFloat(o.subMat||0).toFixed(2))
               + _linhaRegistro("Subtotal Mão de Obra", "R$ "+parseFloat(o.subMao||0).toFixed(2))
               + _linhaRegistro("Taxa Adm.", "R$ "+parseFloat(o.taxaAdm||0).toFixed(2))
               + _linhaRegistro("Extras", "R$ "+parseFloat(o.extras||0).toFixed(2))
               + _linhaRegistro("Margem", (o.margem||0)+"%")
               + _linhaRegistro("VALOR TOTAL", "R$ "+parseFloat(o.total||o.valorTotal||0).toFixed(2))
             + '</div>';
  }
  else if (tipo === "diario") {
    titulo = "📁 Diário de Obras";
    // Mescla dias do registros.dias com diario_entries (onSnapshot) para evitar desaparecimento
    var diasMapa = {};
    (r.dias||[]).forEach(function(d){ if(d.data) diasMapa[d.data] = d; });
    (diario||[]).filter(function(d){ return d.orc === r.orc; }).forEach(function(d){
      if(d.data) diasMapa[d.data] = d; // diario_entries tem prioridade (mais confiável)
    });
    var dias = Object.values(diasMapa).sort(function(a,b){ return b.data.localeCompare(a.data); });
    if (!dias.length) {
      conteudo = '<p style="color:#aaa;padding:12px;text-align:center">Nenhum dia registrado ainda.</p>';
    } else {
      conteudo = dias.map(function(d){
        var dataFmt=d.data.split("-").reverse().join("/");
        var cor=d.fechado?"#43a047":"#fb8c00";
        return '<div style="border:1px solid #f0f0f0;border-radius:8px;padding:10px;margin-bottom:8px">'
          +'<div style="display:flex;justify-content:space-between;margin-bottom:6px">'
          +'<span style="background:#e8f0fe;color:#1a73e8;border-radius:8px;padding:3px 10px;font-size:0.8rem;font-weight:bold">📅 '+dataFmt+'</span>'
          +'<span style="background:'+cor+';color:white;border-radius:8px;padding:2px 8px;font-size:0.75rem">'+(d.fechado?"✅ Fechado":"🔄 Aberto")+'</span>'
          +'</div>'
          +(d.texto?'<p style="font-size:0.85rem;color:#444;margin-bottom:8px;line-height:1.5">'+d.texto+'</p>':'<p style="font-size:0.8rem;color:#aaa">Sem anotações.</p>')
          +(d.fotos&&d.fotos.length
            ?'<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">'+d.fotos.map(function(f){ return '<img src="'+f+'" onclick="abrirFotoZoom(\''+f+'\')" style="width:70px;height:70px;object-fit:cover;border-radius:8px;cursor:pointer;border:2px solid #ddd"/>'; }).join('')+'</div>'
            :'')
          +'</div>';
      }).join("");
    }
  }

  var overlay = document.createElement("div");
  overlay.style = "position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.6);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px";
  overlay.innerHTML = '<div style="background:white;border-radius:14px;max-width:620px;width:100%;max-height:90vh;overflow-y:auto;padding:18px">'
    +'<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;border-bottom:2px solid #e8f0fe;padding-bottom:10px">'
    +'<h3 style="margin:0;font-size:1.05rem;color:#1a73e8">'+titulo+'</h3>'
    +'<button onclick="this.closest(\'div[style*=fixed]\').remove()" style="background:#fce8e6;color:#e53935;border:none;border-radius:8px;padding:6px 12px;cursor:pointer;font-weight:bold">✕</button>'
    +'</div>'
    +'<div>'+conteudo+'</div>'
    +'</div>';
  overlay.addEventListener("click", function(e){ if (e.target === overlay) overlay.remove(); });
  document.body.appendChild(overlay);
}

function abrirFotoZoom(src) {
  var overlay=document.createElement("div");
  overlay.style="position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.92);z-index:9999;display:flex;align-items:center;justify-content:center;flex-direction:column";
  overlay.innerHTML='<img src="'+src+'" style="max-width:95%;max-height:80vh;border-radius:10px"/>'
    +'<button onclick="this.parentElement.remove()" style="margin-top:16px;background:#e53935;padding:10px 30px;border-radius:20px;color:white;border:none;font-size:1rem;cursor:pointer">✕ Fechar</button>';
  document.body.appendChild(overlay);
}

function abrirAreaMenu(area) {
  document.getElementById("menuPrincipal").style.display = "none";
  document.getElementById("menuGestao").style.display    = "none";
  document.getElementById("menuFinanceiro").style.display= "none";
  if(area === "gestao")     document.getElementById("menuGestao").style.display     = "block";
  if(area === "financeiro") document.getElementById("menuFinanceiro").style.display = "block";
}

function voltarMenuPrincipal() {
  // Voltar para a página inicial
  document.querySelectorAll('.pagina').forEach(p => p.classList.remove('ativa'));
  document.getElementById('pag-inicio').classList.add('ativa');
  document.getElementById('nav-inicio').classList.add('ativo');
  document.getElementById('conteudo').style.display = 'none';
  document.getElementById('conteudo-interno').innerHTML = '';
  
  if(document.getElementById("aba-dashboard")) {
    document.getElementById("aba-dashboard").style.display = "none";
  }
}

function telaObras() {
  var hoje = new Date().toISOString().split("T")[0];
  var clientesOpts = '<option value="">Selecione o cliente...</option>';
  clientes.forEach(function(c){
    clientesOpts += '<option value="'+c.nome+'">'+c.nome+'</option>';
  });
  return '<h2>🏗️ Obras</h2>'
  +'<div class="card">'
  +'<label>Nome da Obra</label>'
  +'<input type="text" id="nomeObra" placeholder="Ex: Residencia Joao Silva"/>'
  +'<label>Cliente</label>'
  +'<select id="clienteObra" onchange="preencherOrcsObra()">'+clientesOpts+'</select>'
  +'<label>Orcamento Vinculado</label>'
  +'<select id="orcObra"><option value="">Selecione o cliente primeiro...</option></select>'
  +'<label>Valor do Contrato (R$)</label>'
  +'<input type="number" id="valorObra" placeholder="0.00"/>'
  +'<label>Data de Inicio</label>'
  +'<input type="date" id="inicioObra" value="'+hoje+'"/>'
  +'<label>Previsao de Termino</label>'
  +'<input type="date" id="terminoObra"/>'
  +'<label>Status</label>'
  +'<select id="statusObra">'
  +'<option value="aguardando">⏳ Aguardando</option>'
  +'<option value="andamento">🔄 Em Andamento</option>'
  +'<option value="concluida">✅ Concluida</option>'
  +'<option value="cancelada">❌ Cancelada</option>'
  +'</select>'
  +'<button onclick="adicionarObra()">+ Cadastrar Obra</button>'
  +'</div>'
  +'<div class="card" style="margin-bottom:8px">'
  +'<input type="text" id="buscaObra" placeholder="🔍 Buscar obra..." oninput="renderObras()" style="width:100%;padding:10px;border:1px solid #ddd;border-radius:8px;font-size:0.95rem"/>'
  +'</div>'
  +'<div id="listaObras"></div>';
}

function preencherOrcsObra() {
  var nome = document.getElementById("clienteObra").value;
  var el   = document.getElementById("orcObra");
  var c    = clientes.find(function(x){ return x.nome===nome; });
  var lista = (c && c.orcamentos && c.orcamentos.length) ? c.orcamentos : (orcamentos||[]);
  if(!lista.length){
    el.innerHTML='<option value="">Nenhum orçamento salvo</option>'; return;
  }
  var opts='<option value="">Selecione...</option>';
  lista.forEach(function(o){
    var v = o.valorTotal ? ' — R$ '+parseFloat(o.valorTotal).toFixed(2) : '';
    opts+='<option value="'+o.numOrc+'">'+o.numOrc+v+'</option>';
  });
  el.innerHTML=opts;
  // Auto-preenche valor do contrato se ainda estiver vazio
  var inp = document.getElementById("valorObra");
  if (inp && !inp.value) {
    el.onchange = function(){
      var sel = lista.find(function(o){ return o.numOrc === el.value; });
      if (sel && sel.valorTotal && !inp.value) inp.value = parseFloat(sel.valorTotal).toFixed(2);
    };
  }
}

function adicionarObra() {
  var nome    = document.getElementById("nomeObra").value.trim();
  var cliente = document.getElementById("clienteObra").value;
  var orc     = document.getElementById("orcObra").value;
  var valor   = parseFloat(document.getElementById("valorObra").value)||0;
  var inicio  = document.getElementById("inicioObra").value;
  var termino = document.getElementById("terminoObra").value;
  var status  = document.getElementById("statusObra").value;
  if(!nome||!cliente||!orc||valor<=0||!inicio){
    alert("Preencha todos os campos obrigatorios!"); return;
  }
  // Busca o custo orçado (custo total previsto) a partir do orçamento salvo
  var custoOrcado = 0;
  var oOrc = (orcamentos||[]).find(function(o){ return o.numOrc === orc; });
  if (!oOrc) {
    var cli = clientes.find(function(x){ return x.nome === cliente; });
    if (cli && cli.orcamentos) {
      oOrc = cli.orcamentos.find(function(o){ return o.numOrc === orc; });
    }
  }
  if (!oOrc) {
    for (var ci=0; ci<clientes.length && !oOrc; ci++) {
      var orcs = clientes[ci].orcamentos || [];
      oOrc = orcs.find(function(o){ return o.numOrc === orc; });
    }
  }
  if (oOrc) {
    custoOrcado = parseFloat(oOrc.custoTotal || oOrc.custoObra || oOrc.base || 0) || 0;
  }
  var novaObra = {
    id: Date.now(),
    nome:nome, cliente:cliente, orc:orc,
    valorContrato:valor, inicio:inicio,
    termino:termino, status:status,
    valorFinal:0, totalCustos:0,
    custoOrcado: custoOrcado
  };
  obras.push(novaObra);
  salvar("obras", obras);

  // Cria/atualiza registro da obra (pasta do cliente) com dados do
  // cliente, orcamento e da obra, mantendo dias de diario existentes.
  var clienteData = clientes.find(function(c){ return c.nome === cliente; }) || { nome: cliente };
  var idxR = registros.findIndex(function(r){ return r.orc === orc; });
  var diasExistentes = (idxR >= 0 && registros[idxR].dias) ? registros[idxR].dias : [];
  var registroAtualizado = {
    cliente: cliente,
    orc: orc,
    clienteData: {
      nome:  clienteData.nome  || cliente,
      doc:   clienteData.doc   || "",
      tel:   clienteData.tel   || "",
      end:   clienteData.end   || "",
      email: clienteData.email || ""
    },
    orcamento: oOrc ? JSON.parse(JSON.stringify(oOrc)) : null,
    obra: JSON.parse(JSON.stringify(novaObra)),
    dias: diasExistentes
  };
  if (idxR >= 0) registros[idxR] = registroAtualizado;
  else           registros.push(registroAtualizado);
  salvar("registros", registros);

  renderObras();
  atualizarDashboard();
  document.getElementById("nomeObra").value="";
  document.getElementById("valorObra").value="";
  document.getElementById("terminoObra").value="";
}

// Custo da obra: usa lançamentos manuais quando existem; caso contrário
// usa o custo orçado vindo do orçamento vinculado (se houver).
function custoTotalDaObra(o) {
  // Exclui MO dos sócios (executadoPor != "funcionario") — ela é faturamento, não custo
  // Matching por nome da obra OU pelo numOrc (ambos usados em enviarParaCustos)
  var lanc = custos.filter(function(c){
                return (c.obra === o.nome || c.obra === o.orc) &&
                       !(c.tipo === "Mao de Obra" && c.executadoPor && c.executadoPor !== "funcionario");
              })
                   .reduce(function(s,c){ return s + parseFloat(c.valor||0); }, 0);
  if (lanc > 0) return lanc;
  if (o.custoOrcado && o.custoOrcado > 0) return parseFloat(o.custoOrcado);
  // Fallback: tenta achar pelo número do orçamento (global ou dentro do cliente)
  // custoTotal/custoObra no orçamento já são gravados sem MO dos sócios (desde v29)
  var oOrc = (orcamentos||[]).find(function(x){ return x.numOrc === o.orc; });
  if (!oOrc) {
    var cli = clientes.find(function(x){ return x.nome === o.cliente; });
    if (cli && cli.orcamentos) {
      oOrc = cli.orcamentos.find(function(x){ return x.numOrc === o.orc; });
    }
  }
  if (!oOrc) {
    for (var ci=0; ci<clientes.length && !oOrc; ci++) {
      var orcs = clientes[ci].orcamentos || [];
      oOrc = orcs.find(function(x){ return x.numOrc === o.orc; });
    }
  }
  if (oOrc) {
    // Se o orçamento tem moSociosTotal já descontado, usa custoTotal diretamente
    // Caso contrário (orçamentos antigos), subtrai moSociosTotal se disponível
    var custo = parseFloat(oOrc.custoTotal || oOrc.custoObra || oOrc.base || 0) || 0;
    if (!oOrc.moSociosTotal && oOrc.base) {
      // Orçamento antigo: recalcula MO sócios a partir da lista de maoDeObra salva
      var moSoc = 0;
      (oOrc.maoDeObra || []).forEach(function(s){
        if ((s.executadoPor||"funcionario") !== "funcionario") moSoc += (s.qtd*s.unit);
      });
      custo = Math.max(0, custo - moSoc);
    }
    return custo;
  }
  return 0;
}

function renderObras() {
  var el = document.getElementById("listaObras");
  if(!el) return;
  var busca=(document.getElementById("buscaObra").value||"").toLowerCase();
  var lista=obras.filter(function(o){ return o.nome.toLowerCase().includes(busca)||o.cliente.toLowerCase().includes(busca); });
  if(!lista.length){el.innerHTML='<p style="color:#888;padding:12px">Nenhuma obra cadastrada.</p>';return;}
  var cores  ={aguardando:"#fb8c00",andamento:"#1a73e8",concluida:"#43a047",cancelada:"#e53935"};
  var labels ={aguardando:"⏳ Aguardando",andamento:"🔄 Em Andamento",concluida:"✅ Concluida",cancelada:"❌ Cancelada"};
  var html="";
  lista.forEach(function(o, idx){
    var cor    = cores[o.status]||"#888";
    var label  = labels[o.status]||o.status;
    var custoObra = custoTotalDaObra(o);
    var lucro  = (o.valorFinal>0?o.valorFinal:o.valorContrato) - custoObra;
    var iniF   = o.inicio?o.inicio.split("-").reverse().join("/"):"—";
    var terF   = o.termino?o.termino.split("-").reverse().join("/"):"—";
    html+='<div style="background:white;border-radius:14px;padding:16px;box-shadow:0 2px 8px rgba(0,0,0,0.08);margin-bottom:14px;border-top:4px solid '+cor+'">'
      +'<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:10px">'
      +'<div>'
      +'<div style="font-weight:bold;font-size:1rem">'+o.nome+'</div>'
      +'<div style="font-size:0.8rem;color:#888">👤 '+o.cliente+' | 📋 '+o.orc+'</div>'
      +'</div>'
      +'<span style="background:'+cor+';color:white;border-radius:12px;padding:3px 10px;font-size:0.75rem;white-space:nowrap">'+label+'</span>'
      +'</div>'
      +'<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:0.8rem;color:#666;margin-bottom:10px">'
      +'<div>📅 Inicio: <strong>'+iniF+'</strong></div>'
      +'<div>🏁 Termino: <strong>'+terF+'</strong></div>'
      +'</div>'
      +'<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;text-align:center;margin-bottom:10px">'
      +'<div style="background:#e8f0fe;border-radius:8px;padding:8px">'
      +'<div style="font-size:0.7rem;color:#888">Contrato</div>'
      +'<div style="font-weight:bold;color:#1a73e8;font-size:0.85rem">R$ '+parseFloat(o.valorContrato).toFixed(2)+'</div>'
      +'</div>'
      +'<div style="background:#fce8e6;border-radius:8px;padding:8px">'
      +'<div style="font-size:0.7rem;color:#888">Custos</div>'
      +'<div style="font-weight:bold;color:#e53935;font-size:0.85rem">R$ '+custoObra.toFixed(2)+'</div>'
      +'</div>'
      +'<div style="background:#e6f4ea;border-radius:8px;padding:8px">'
      +'<div style="font-size:0.7rem;color:#888">Lucro</div>'
      +'<div style="font-weight:bold;color:#43a047;font-size:0.85rem">R$ '+lucro.toFixed(2)+'</div>'
      +'</div>'
      +'</div>'
      +'<div style="display:flex;gap:8px;flex-wrap:wrap">'
      +'<select onchange="atualizarStatusObra('+idx+',this.value)" style="flex:1;padding:8px;border:1px solid #ddd;border-radius:8px;font-size:0.85rem">'
      +'<option value="aguardando"'+(o.status==="aguardando"?" selected":"")+'>⏳ Aguardando</option>'
      +'<option value="andamento"'+(o.status==="andamento"?" selected":"")+'>🔄 Em Andamento</option>'
      +'<option value="concluida"'+(o.status==="concluida"?" selected":"")+'>✅ Concluida</option>'
      +'<option value="cancelada"'+(o.status==="cancelada"?" selected":"")+'>❌ Cancelada</option>'
      +'</select>'
      +'<span onclick="removerObra('+idx+')" style="background:#fce8e6;color:#e53935;border-radius:8px;padding:8px 12px;cursor:pointer;font-size:0.85rem">🗑️</span>'
      +'</div>'
      +(o.status==="concluida"?
        (o.valorFinal && parseFloat(o.valorFinal) > 0
          ? '<div style="margin-top:10px;background:#e6f4ea;border-radius:10px;padding:10px;display:flex;justify-content:space-between;align-items:center;gap:8px">'
            +'<div><div style="font-size:0.7rem;color:#43a047;font-weight:bold">💰 Valor Final Recebido</div>'
            +'<div style="font-size:1rem;font-weight:bold;color:#1F2937">R$ '+parseFloat(o.valorFinal).toFixed(2)+'</div></div>'
            +'<button onclick="editarValorFinal('+idx+')" style="background:white;color:#43a047;border:1px solid #43a047;border-radius:8px;padding:6px 12px;font-size:0.78rem;cursor:pointer">✏️ Editar</button>'
            +'</div>'
          : '<div style="margin-top:10px;background:#e6f4ea;border-radius:10px;padding:10px">'
            +'<label style="font-size:0.8rem;color:#43a047;font-weight:bold">💰 Valor Final Recebido (R$)</label>'
            +'<div style="display:flex;gap:8px;margin-top:6px">'
            +'<input type="number" id="valorFinal_'+idx+'" value="" placeholder="0.00" style="flex:1;padding:8px;border:1px solid #43a047;border-radius:8px;font-size:0.9rem"/>'
            +'<button onclick="salvarValorFinal('+idx+')" style="background:#43a047;padding:8px 14px;font-size:0.85rem">Salvar</button>'
            +'</div></div>')
        :'')
      +'</div>';
  });
  el.innerHTML=html;
}

function atualizarStatusObra(idx, novoStatus) {
  obras[idx].status = novoStatus;
  salvar("obras", obras);
  renderObras();
  atualizarDashboard();
}

function salvarValorFinal(idx) {
  var inp = document.getElementById("valorFinal_"+idx);
  var val = inp ? parseFloat(inp.value)||0 : 0;
  if (val <= 0) { alert("Informe um valor maior que zero."); return; }
  obras[idx].valorFinal = val;
  salvar("obras", obras);
  renderObras();
  try { atualizarDashboard(); } catch(e){}
  var lembrete = document.getElementById("lembrete-agenda");
  if(lembrete && typeof lembreteAgendaDashboard === "function") {
    lembrete.innerHTML = lembreteAgendaDashboard();
  }
  alert("Valor final salvo!");
}

function editarValorFinal(idx) {
  obras[idx].valorFinal = 0;
  salvar("obras", obras);
  renderObras();
  try { atualizarDashboard(); } catch(e){}
}

function removerObra(idx) {
  if(!confirm("Remover a obra "+obras[idx].nome+"?")) return;
  obras.splice(idx,1);
  salvar("obras", obras);
  renderObras();
  atualizarDashboard();
}

var agendaMesAtual = new Date().getMonth();
var agendaAnoAtual = new Date().getFullYear();

function telaAgenda() {
  var hoje = new Date().toISOString().split("T")[0];
  var obrasOpts = '<option value="">Compromisso Geral</option>';
  obras.forEach(function(o){
    obrasOpts += '<option value="'+o.nome+'">🏗️ '+o.nome+'</option>';
  });
  return '<h2>📅 Agenda de Obras</h2>'
  +'<div id="calendarioContainer"></div>'
  +'<div id="eventosDia" style="margin-top:12px"></div>'
  +'<div class="card" style="margin-top:12px">'
  +'<h3 style="color:#1a73e8;margin-bottom:12px">➕ Nova Reuniao / Compromisso</h3>'
  +'<label>Data</label>'
  +'<input type="date" id="dataReuniao" value="'+hoje+'"/>'
  +'<label>Hora</label>'
  +'<input type="time" id="horaReuniao" value="08:00"/>'
  +'<label>Assunto</label>'
  +'<input type="text" id="assuntoReuniao" placeholder="Ex: Visita tecnica, Reuniao cliente..."/>'
  +'<label>Participantes</label>'
  +'<input type="text" id="participantesReuniao" placeholder="Ex: Joao, Maria, Pedro..."/>'
  +'<label>Vincular a Obra (opcional)</label>'
  +'<select id="obraReuniao">'+obrasOpts+'</select>'
  +'<button onclick="adicionarReuniao()">💾 Salvar Compromisso</button>'
  +'</div>';
}

function renderAgenda() {
  var container = document.getElementById("calendarioContainer");
  if(!container) return;
  var meses = ["Janeiro","Fevereiro","Marco","Abril","Maio","Junho",
               "Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
  var primeiroDia = new Date(agendaAnoAtual, agendaMesAtual, 1).getDay();
  var diasNoMes   = new Date(agendaAnoAtual, agendaMesAtual+1, 0).getDate();
  var hoje        = new Date().toISOString().split("T")[0];
  var cores       = {aguardando:"#fb8c00",andamento:"#1a73e8",concluida:"#43a047",cancelada:"#e53935"};
  var diasComEvento = {};

  obras.forEach(function(o){
    if(o.inicio && o.termino){
      var d   = new Date(o.inicio);
      var fim = new Date(o.termino);
      while(d <= fim){
        var key = d.toISOString().split("T")[0];
        diasComEvento[key] = diasComEvento[key]||[];
        diasComEvento[key].push({tipo:"obra", status:o.status, nome:o.nome});
        d.setDate(d.getDate()+1);
      }
    }
  });

  reunioes.forEach(function(r){
    diasComEvento[r.data] = diasComEvento[r.data]||[];
    diasComEvento[r.data].push({tipo:"reuniao"});
  });

  var html = '<div class="card" style="padding:12px">'
    +'<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">'
    +'<button onclick="mudarMesAgenda(-1)" style="background:#e8f0fe;color:#1a73e8;padding:8px 16px;border-radius:20px;border:none;font-size:1rem;cursor:pointer">◀</button>'
    +'<strong style="font-size:1rem;color:#1a73e8">'+meses[agendaMesAtual]+' '+agendaAnoAtual+'</strong>'
    +'<button onclick="mudarMesAgenda(1)" style="background:#e8f0fe;color:#1a73e8;padding:8px 16px;border-radius:20px;border:none;font-size:1rem;cursor:pointer">▶</button>'
    +'</div>'
    +'<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:3px;text-align:center;margin-bottom:6px">'
    +'<div style="font-size:0.7rem;color:#e53935;font-weight:bold">Dom</div>'
    +'<div style="font-size:0.7rem;color:#666;font-weight:bold">Seg</div>'
    +'<div style="font-size:0.7rem;color:#666;font-weight:bold">Ter</div>'
    +'<div style="font-size:0.7rem;color:#666;font-weight:bold">Qua</div>'
    +'<div style="font-size:0.7rem;color:#666;font-weight:bold">Qui</div>'
    +'<div style="font-size:0.7rem;color:#666;font-weight:bold">Sex</div>'
    +'<div style="font-size:0.7rem;color:#888;font-weight:bold">Sab</div>'
    +'</div>'
    +'<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:3px;text-align:center">';

  for(var i=0; i<primeiroDia; i++) html += '<div></div>';

  for(var dia=1; dia<=diasNoMes; dia++){
    var dataStr = agendaAnoAtual+"-"
      +String(agendaMesAtual+1).padStart(2,"0")+"-"
      +String(dia).padStart(2,"0");
    var isHoje     = dataStr===hoje;
    var eventos    = diasComEvento[dataStr]||[];
    var temObra    = eventos.find(function(e){ return e.tipo==="obra"; });
    var temReuniao = eventos.find(function(e){ return e.tipo==="reuniao"; });
    var corFundo   = isHoje?"#1a73e8":(temObra?(cores[temObra.status]||"#888")+"33":"transparent");
    var corTexto   = isHoje?"white":"#333";
    var borda      = isHoje?"2px solid #1a73e8":(temObra?"1px solid "+(cores[temObra.status]||"#ddd"):"1px solid #f0f0f0");

    html += '<div onclick="verEventosDia(\''+dataStr+'\')" style="'
      +'background:'+corFundo+';color:'+corTexto+';border:'+borda+';'
      +'border-radius:8px;padding:6px 2px;cursor:pointer;min-height:36px">'
      +'<div style="font-size:0.82rem;font-weight:'+(isHoje?"bold":"normal")+'">'+dia+'</div>'
      +(temReuniao?'<div style="width:6px;height:6px;background:#fb8c00;border-radius:50%;margin:0 auto"></div>':'')
      +'</div>';
  }

  html += '</div></div>';
  container.innerHTML = html;
}

function mudarMesAgenda(dir) {
  agendaMesAtual += dir;
  if(agendaMesAtual>11){ agendaMesAtual=0; agendaAnoAtual++; }
  if(agendaMesAtual<0) { agendaMesAtual=11; agendaAnoAtual--; }
  renderAgenda();
}

function verEventosDia(data) {
  var el = document.getElementById("eventosDia");
  if(!el) return;
  var dataFmt = data.split("-").reverse().join("/");
  var cores   = {aguardando:"#fb8c00",andamento:"#1a73e8",concluida:"#43a047",cancelada:"#e53935"};
  var labels  = {aguardando:"⏳ Aguardando",andamento:"🔄 Em Andamento",concluida:"✅ Concluida",cancelada:"❌ Cancelada"};
  var obrasNoDia    = obras.filter(function(o){ return o.inicio<=data && o.termino>=data; });
  var reunioesNoDia = reunioes.filter(function(r){ return r.data===data; });
  if(!obrasNoDia.length&&!reunioesNoDia.length){
    el.innerHTML='<div class="card" style="text-align:center;color:#aaa">📅 '+dataFmt+' — Nenhum evento.</div>'; return;
  }
  var html='<div class="card"><h3 style="color:#1a73e8;margin-bottom:12px">📅 '+dataFmt+'</h3>';
  obrasNoDia.forEach(function(o){
    var cor  = cores[o.status]||"#888";
    var tipo = o.inicio===data?"🚀 Inicio":(o.termino===data?"🏁 Termino":"🔄 Em Execucao");
    html+='<div style="background:white;border-radius:10px;padding:12px;margin-bottom:8px;border-left:4px solid '+cor+'">'
      +'<div style="display:flex;justify-content:space-between">'
      +'<strong>🏗️ '+o.nome+'</strong>'
      +'<span style="background:'+cor+';color:white;border-radius:10px;padding:2px 8px;font-size:0.72rem">'+labels[o.status]+'</span>'
      +'</div>'
      +'<div style="font-size:0.8rem;color:#888;margin-top:4px">'+tipo+' | 👤 '+o.cliente+'</div>'
      +'</div>';
  });
  reunioesNoDia.forEach(function(r){
    html+='<div style="background:#fff8e1;border-radius:10px;padding:12px;margin-bottom:8px;border-left:4px solid #fb8c00">'
      +'<div style="display:flex;justify-content:space-between">'
      +'<strong>👥 '+r.assunto+'</strong>'
      +'<span style="background:#fb8c00;color:white;border-radius:10px;padding:2px 8px;font-size:0.72rem">⏰ '+r.hora+'</span>'
      +'</div>'
      +(r.participantes?'<div style="font-size:0.8rem;color:#888;margin-top:4px">👤 '+r.participantes+'</div>':'')
      +(r.obra?'<div style="font-size:0.8rem;color:#1a73e8;margin-top:2px">🏗️ '+r.obra+'</div>':'')
      +'<span onclick="removerReuniao(\''+r.id+'\')" style="color:red;font-size:0.78rem;cursor:pointer;margin-top:6px;display:inline-block">🗑️ Remover</span>'
      +'</div>';
  });
  html+='</div>';
  el.innerHTML=html;
}

function adicionarReuniao() {
  var data          = document.getElementById("dataReuniao").value;
  var hora          = document.getElementById("horaReuniao").value;
  var assunto       = document.getElementById("assuntoReuniao").value.trim();
  var participantes = document.getElementById("participantesReuniao").value.trim();
  var obra          = document.getElementById("obraReuniao").value;
  if(!data||!hora||!assunto){alert("Preencha data, hora e assunto!");return;}
  reunioes.push({id:Date.now(),data:data,hora:hora,assunto:assunto,participantes:participantes,obra:obra});
  salvar("reunioes",reunioes);
  renderAgenda();
  verEventosDia(data);
  try { atualizarDashboard(); } catch(e){}
  document.getElementById("assuntoReuniao").value="";
  document.getElementById("participantesReuniao").value="";
  alert("Compromisso salvo!");
}

function removerReuniao(id) {
  id=parseInt(id);
  var r=reunioes.find(function(x){ return x.id===id; });
  if(!confirm("Remover este compromisso?")) return;
  reunioes=reunioes.filter(function(x){ return x.id!==id; });
  salvar("reunioes",reunioes);
  renderAgenda();
  try { atualizarDashboard(); } catch(e){}
  if(r) verEventosDia(r.data);
}

function lembreteAgendaDashboard() {
  var hoje = new Date().toISOString().split("T")[0];

  // Junta tudo (reunioes + inicios/terminos de obra) em uma so lista
  var eventos = [];
  reunioes.forEach(function(r){
    if (!r.data) return;
    eventos.push({
      data: r.data,
      hora: r.hora || "",
      icone: "👥",
      titulo: r.assunto || "Reuniao",
      sub: (r.obra ? r.obra : "") + (r.participantes ? (r.obra?" • ":"")+r.participantes : "")
    });
  });
  obras.forEach(function(o){
    if (o.inicio) {
      eventos.push({ data:o.inicio,  hora:"", icone:"🚀", titulo:"Inicio: "+o.nome, sub:o.cliente||"" });
    }
    if (o.termino) {
      eventos.push({ data:o.termino, hora:"", icone:"🏁", titulo:"Termino: "+o.nome, sub:o.cliente||"" });
    }
  });

  // So mostra eventos de hoje em diante
  eventos = eventos.filter(function(e){ return e.data >= hoje; });
  if (!eventos.length) return "";

  // Ordena por data e hora
  eventos.sort(function(a,b){
    if (a.data !== b.data) return a.data.localeCompare(b.data);
    return (a.hora||"").localeCompare(b.hora||"");
  });

  function fmtData(d){
    var partes = d.split("-");
    return partes[2]+"/"+partes[1];
  }
  function rotuloData(d){
    if (d === hoje) return "Hoje";
    var amanha = new Date(); amanha.setDate(amanha.getDate()+1);
    var amanhaStr = amanha.toISOString().split("T")[0];
    if (d === amanhaStr) return "Amanha";
    return fmtData(d);
  }

  // Agrupa por data
  var grupos = {};
  eventos.forEach(function(e){
    if (!grupos[e.data]) grupos[e.data] = [];
    grupos[e.data].push(e);
  });
  var datas = Object.keys(grupos).sort();

  var html = '<div style="background:#fff8e1;border-radius:12px;padding:14px;margin-bottom:14px;border-left:4px solid #fb8c00">'
    + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">'
    + '<div style="font-weight:bold;color:#fb8c00">📅 Agenda — Proximos compromissos</div>'
    + '<span style="background:#fb8c00;color:white;border-radius:10px;padding:2px 10px;font-size:0.72rem;font-weight:bold">'+eventos.length+'</span>'
    + '</div>';

  datas.forEach(function(d){
    var ehHoje = (d === hoje);
    var corBloco = ehHoje ? "#fff3cd" : "#ffffff";
    var corTexto = ehHoje ? "#fb8c00" : "#1a73e8";
    html += '<div style="background:'+corBloco+';border-radius:8px;padding:8px 10px;margin-bottom:6px;border:1px solid #fde68a">'
         +  '<div style="font-size:0.75rem;font-weight:bold;color:'+corTexto+';margin-bottom:4px">'+rotuloData(d)+(ehHoje?" • HOJE":"")+'</div>';
    grupos[d].forEach(function(e){
      html += '<div style="font-size:0.85rem;color:#444;margin:3px 0;display:flex;gap:6px;align-items:flex-start">'
           +  '<span>'+e.icone+'</span>'
           +  '<div style="flex:1">'
           +  (e.hora ? '<strong>'+e.hora+'</strong> — ' : '')
           +  '<strong>'+e.titulo+'</strong>'
           +  (e.sub ? '<div style="font-size:0.75rem;color:#888">'+e.sub+'</div>' : '')
           +  '</div></div>';
    });
    html += '</div>';
  });

  return html + '</div>';
}

// ====== SISTEMA DE PONTO ======

function abrirPonto() {
  var hoje = new Date().toISOString().split('T')[0];
  var chave = "ponto_" + usuarioAtual.usuario + "_" + hoje;
  var registro = JSON.parse(localStorage.getItem(chave) || '{}');

  var ordem  = ["entrada","saidaAlmoco","retornoAlmoco","saida"];
  var labels = ["✅ Registrar Entrada","🍽️ Saída para Almoço","🔙 Retorno do Almoço","🏁 Registrar Saída"];
  var cores  = ["#16a34a","#f59e0b","#2563EB","#dc2626"];
  var nomesLabel = ["Entrada","Saída Almoço","Retorno Almoço","Saída"];

  // Descobrir próximo registro
  var proximo = 0;
  for (var i = 0; i < ordem.length; i++) {
    if (registro[ordem[i]]) proximo = i + 1;
  }

  // Montar registros do dia
  var htmlRegistros = "";
  for (var i = 0; i < ordem.length; i++) {
    if (registro[ordem[i]]) {
      htmlRegistros +=
        '<div style="display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid #f3f4f6">'
        +'<span style="color:#6B7280;font-size:0.9rem">'+nomesLabel[i]+'</span>'
        +'<strong style="color:#1F2937">'+registro[ordem[i]]+'</strong>'
        +'</div>';
    }
  }

  // Calcular horas se saída registrada
  var resumo = "";
  if (registro.entrada && registro.saida) {
    resumo = calcularHorasPonto(registro);
  }

  // Botão inteligente
  var btnBater = proximo < 4
    ? '<button onclick="baterPonto(\''+ordem[proximo]+'\')" style="background:'+cores[proximo]+';color:white;border:none;border-radius:12px;padding:14px;width:100%;font-weight:bold;font-size:1rem;cursor:pointer">'+labels[proximo]+'</button>'
    : '<div style="background:#f3f4f6;color:#6b7280;border-radius:12px;padding:14px;text-align:center;font-weight:bold">✅ Ponto completo do dia!</div>';

  var areaPonto = document.getElementById("area-ponto");
  if (areaPonto) {
    areaPonto.innerHTML =
      '<div style="background:white;border-radius:16px;padding:20px;margin-top:16px;box-shadow:0 2px 10px rgba(0,0,0,0.08)">'
      +'<h3 style="margin:0 0 16px;color:#1F2937;font-size:1.1rem">⏱️ Controle de Ponto - '+hoje.split('-').reverse().join('/')+'</h3>'
      +htmlRegistros
      +(resumo?'<div style="background:#f0f9ff;padding:12px;border-radius:10px;margin:12px 0">'+resumo+'</div>':'')
      +btnBater
      +'</div>';
  }
}

function baterPonto(tipo) {
  var agora = new Date();
  var hora = agora.getHours().toString().padStart(2,'0')+':'+agora.getMinutes().toString().padStart(2,'0');
  var hoje = agora.toISOString().split('T')[0];
  var chave = "ponto_" + usuarioAtual.usuario + "_" + hoje;
  var registro = JSON.parse(localStorage.getItem(chave) || '{}');

  registro[tipo] = hora;
  localStorage.setItem(chave, JSON.stringify(registro));

  // Salva também no Firebase para a Folha de Ponto consultar
  try {
    db.collection("pontos").doc(usuarioAtual.usuario + "_" + hoje).set({
      usuario: usuarioAtual.usuario,
      nome: usuarioAtual.nome,
      data: hoje,
      entrada: registro.entrada || null,
      saidaAlmoco: registro.saidaAlmoco || null,
      retornoAlmoco: registro.retornoAlmoco || null,
      saida: registro.saida || null
    }, { merge: true }).catch(function(e){ console.error("Erro ao salvar ponto:", e); });
  } catch(e) { console.error("Erro ao gravar ponto no Firestore:", e); }

  abrirPonto(); // Atualiza a tela
}

function calcularHorasPonto(registro) {
  try {
    var entrada = registro.entrada.split(':');
    var saida = registro.saida.split(':');
    var totalMinutos = (parseInt(saida[0])*60 + parseInt(saida[1])) - (parseInt(entrada[0])*60 + parseInt(entrada[1]));
    
    if (registro.saidaAlmoco && registro.retornoAlmoco) {
      var almoco = registro.saidaAlmoco.split(':');
      var retorno = registro.retornoAlmoco.split(':');
      totalMinutos -= (parseInt(retorno[0])*60 + parseInt(retorno[1])) - (parseInt(almoco[0])*60 + parseInt(almoco[1]));
    }
    
    var horas = Math.floor(totalMinutos / 60);
    var minutos = totalMinutos % 60;
    return '⏰ Total trabalhado: <strong>' + horas + 'h' + (minutos > 0 ? minutos + 'min' : '') + '</strong>';
  } catch(e) {
    return '';
  }
}

// ====== FIM SISTEMA DE PONTO ======

// ====== FOLHA DE PONTO — RH ======

function abrirFolhaPonto() {
  // Garante que a área de conteúdo apareça
  var conteudo = document.getElementById("conteudo");
  var conteudoInterno = document.getElementById("conteudo-interno");
  if (!conteudo || !conteudoInterno) {
    alert("Area de conteudo nao encontrada. Recarregue a pagina.");
    return;
  }
  document.querySelectorAll(".pagina").forEach(function(p){ p.classList.remove("ativa"); });
  document.querySelectorAll(".nav-item").forEach(function(n){ n.classList.remove("ativo"); });
  conteudo.style.display = "block";
  conteudoInterno.innerHTML = '<div class="card"><p>Carregando folha de ponto...</p></div>';
  window.scrollTo(0,0);

  var mesAtual = new Date().toISOString().substring(0, 7);

  db.collection("pontos")
    .where("data", ">=", mesAtual + "-01")
    .where("data", "<=", mesAtual + "-31")
    .get().then(function(snap) {

      var funcionarios = {};
      snap.forEach(function(doc) {
        var d = doc.data();
        if (!funcionarios[d.usuario]) {
          funcionarios[d.usuario] = { nome: d.nome, registros: [] };
        }
        funcionarios[d.usuario].registros.push(d);
      });

      // Inclui pontos do dispositivo atual (caso ainda não tenham subido pro Firebase)
      try {
        for (var i = 0; i < localStorage.length; i++) {
          var k = localStorage.key(i);
          if (k && k.indexOf("ponto_") === 0) {
            var partes = k.split("_");
            var usu = partes[1];
            var dt  = partes.slice(2).join("_");
            if (dt && dt.indexOf(mesAtual) === 0) {
              var reg = JSON.parse(localStorage.getItem(k) || "{}");
              reg.usuario = usu; reg.data = dt;
              if (!reg.nome) reg.nome = (usuarioAtual && usuarioAtual.usuario===usu) ? usuarioAtual.nome : usu;
              if (!funcionarios[usu]) funcionarios[usu] = { nome: reg.nome, registros: [] };
              var jaTem = funcionarios[usu].registros.some(function(r){ return r.data === dt; });
              if (!jaTem) funcionarios[usu].registros.push(reg);
            }
          }
        }
      } catch(e) { console.error("Erro lendo pontos locais:", e); }

      var html = '<div style="padding:12px 16px 8px">'
        +'<button onclick="voltarMenuPrincipal()" style="background:#F3F4F6;color:#374151;border:none;border-radius:12px;padding:10px 20px;font-size:0.85rem;font-weight:700;cursor:pointer">← Voltar</button>'
        +'</div>'
        +'<div style="padding:0 16px 16px">'
        +'<h2 style="color:#1a73e8;margin:0 0 4px">🗂️ Folha de Ponto</h2>'
        +'<p style="color:#9CA3AF;font-size:0.8rem;margin:0 0 16px">'+formatarMesBR(mesAtual)+'</p>';

      if (Object.keys(funcionarios).length === 0) {
        html += '<div style="text-align:center;padding:40px 16px;color:#9CA3AF">'
          +'<div style="font-size:2.5rem">📭</div>'
          +'<p style="margin-top:8px">Nenhum registro neste mês.</p></div>';
      } else {
        Object.keys(funcionarios).forEach(function(usuario) {
          var f = funcionarios[usuario];
          var totalExtras = 0;
          f.registros.forEach(function(r) {
            if (r.entrada && r.saida) totalExtras += calcularExtraMin(r);
          });
          html += '<div onclick="abrirFolhaFuncionario(\''+usuario+'\')" '
            +'style="background:white;border-radius:14px;padding:14px 16px;display:flex;justify-content:space-between;align-items:center;box-shadow:0 2px 8px rgba(0,0,0,0.07);cursor:pointer;margin-bottom:10px">'
            +'<div>'
            +'<div style="font-weight:700;color:#1F2937">'+f.nome+'</div>'
            +'<div style="font-size:0.75rem;color:#9CA3AF">'+f.registros.length+' dias registrados</div>'
            +'</div>'
            +(totalExtras > 0
              ? '<span style="background:#fef2f2;color:#dc2626;font-size:0.75rem;font-weight:700;padding:4px 10px;border-radius:20px">⚡ '+minParaHora(totalExtras)+' extra</span>'
              : '<span style="background:#f0fdf4;color:#16a34a;font-size:0.75rem;font-weight:700;padding:4px 10px;border-radius:20px">✅ Normal</span>'
            )
            +'</div>';
        });
      }

      html += '</div>';
      document.getElementById("conteudo-interno").innerHTML = html;
      window._folhaDados = funcionarios;
      window._folhaMes = mesAtual;
    })
    .catch(function(err){
      console.error("Erro ao carregar folha de ponto:", err);
      document.getElementById("conteudo-interno").innerHTML =
        '<div class="card"><h2>Erro ao carregar folha de ponto</h2>'
        +'<p>'+(err && err.message ? err.message : err)+'</p></div>';
    });
}

function abrirFolhaFuncionario(usuario) {
  var f = window._folhaDados[usuario];
  var mes = window._folhaMes;

  var html = '<div style="padding:12px 16px 8px">'
    +'<button onclick="abrirFolhaPonto()" style="background:#F3F4F6;color:#374151;border:none;border-radius:12px;padding:10px 20px;font-size:0.85rem;font-weight:700;cursor:pointer">← Voltar</button>'
    +'</div>'
    +'<div style="padding:0 16px 16px">'
    +'<h2 style="color:#1a73e8;margin:0 0 4px">'+f.nome+'</h2>'
    +'<p style="color:#9CA3AF;font-size:0.8rem;margin:0 0 16px">'+formatarMesBR(mes)+'</p>'
    +'<button onclick="gerarPDFPonto(\''+usuario+'\')" style="background:#1a73e8;color:white;border:none;border-radius:12px;padding:10px 20px;font-weight:700;cursor:pointer;margin-bottom:16px">📄 Gerar PDF</button>';

  f.registros.sort(function(a,b){ return a.data.localeCompare(b.data); });

  html += '<div style="background:white;border-radius:14px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.07)">'
    +'<table style="width:100%;border-collapse:collapse">'
    +'<thead><tr style="background:#1a73e8;color:white">'
    +'<th style="padding:12px 8px;text-align:left;font-size:0.8rem">Data</th>'
    +'<th style="padding:12px 8px;text-align:center;font-size:0.8rem">Entrada</th>'
    +'<th style="padding:12px 8px;text-align:center;font-size:0.8rem">S.Almoço</th>'
    +'<th style="padding:12px 8px;text-align:center;font-size:0.8rem">R.Almoço</th>'
    +'<th style="padding:12px 8px;text-align:center;font-size:0.8rem">Saída</th>'
    +'<th style="padding:12px 8px;text-align:center;font-size:0.8rem">Horas</th>'
    +'</tr></thead><tbody>';

  f.registros.forEach(function(r) {
    var extra = (r.entrada && r.saida) ? calcularExtraMin(r) : 0;
    var normal = (r.entrada && r.saida) ? calcularNormalMin(r) : 0;
    var horas = extra > 0 ? '+'+minParaHora(extra) : minParaHora(normal);
    var cor = extra > 0 ? '#dc2626' : '#16a34a';
    
    html += '<tr>'
      +'<td style="padding:10px 8px;border-bottom:1px solid #f3f4f6;font-size:0.85rem">'+formatarDataBR(r.data)+'</td>'
      +'<td style="padding:10px 8px;border-bottom:1px solid #f3f4f6;text-align:center;font-size:0.85rem">'+(r.entrada||'—')+'</td>'
      +'<td style="padding:10px 8px;border-bottom:1px solid #f3f4f6;text-align:center;font-size:0.85rem">'+(r.saidaAlmoco||'—')+'</td>'
      +'<td style="padding:10px 8px;border-bottom:1px solid #f3f4f6;text-align:center;font-size:0.85rem">'+(r.retornoAlmoco||'—')+'</td>'
      +'<td style="padding:10px 8px;border-bottom:1px solid #f3f4f6;text-align:center;font-size:0.85rem">'+(r.saida||'—')+'</td>'
      +'<td style="padding:10px 8px;border-bottom:1px solid #f3f4f6;text-align:center;font-weight:700;color:'+cor+';font-size:0.85rem">'+horas+'</td>'
      +'</tr>';
  });

  html += '</tbody></table></div></div>';
  document.getElementById("conteudo-interno").innerHTML = html;
  window._folhaMes = mes;
}

function gerarPDFPonto(usuario) {
  var f = window._folhaDados[usuario];
  var mes = window._folhaMes;

  f.registros.sort(function(a,b){ return a.data.localeCompare(b.data); });

  var totalNormal = 0, totalExtra = 0;
  var linhasPDF = f.registros.map(function(r) {
    var extra  = (r.entrada && r.saida) ? calcularExtraMin(r)  : 0;
    var normal = (r.entrada && r.saida) ? calcularNormalMin(r) : 0;
    totalNormal += normal;
    totalExtra  += extra;
    return '<tr>'
      +'<td>'+formatarDataBR(r.data)+'</td>'
      +'<td>'+(r.entrada||'—')+'</td>'
      +'<td>'+(r.saidaAlmoco||'—')+'</td>'
      +'<td>'+(r.retornoAlmoco||'—')+'</td>'
      +'<td>'+(r.saida||'—')+'</td>'
      +'<td style="color:'+(extra>0?'#dc2626':'#16a34a')+';font-weight:bold">'
      +(extra>0?'+'+minParaHora(extra):minParaHora(normal))+'</td>'
      +'</tr>';
  }).join('');

  var conteudoPDF =
    '<!DOCTYPE html><html><head><meta charset="UTF-8">'
    +'<style>'
    +'body{font-family:Arial,sans-serif;padding:32px;color:#1F2937}'
    +'h1{color:#1a73e8;margin-bottom:4px;font-size:1.3rem}'
    +'p.sub{color:#9CA3AF;margin:0 0 20px;font-size:0.85rem}'
    +'.resumo{display:flex;gap:16px;margin-bottom:24px}'
    +'.resumo div{background:#f9fafb;border-radius:8px;padding:10px 18px;text-align:center;border:1px solid #e5e7eb}'
    +'.resumo .label{font-size:10px;color:#9CA3AF;text-transform:uppercase}'
    +'.resumo .valor{font-size:1.2rem;font-weight:800;color:#1F2937}'
    +'table{width:100%;border-collapse:collapse}'
    +'th{background:#1a73e8;color:white;padding:9px 8px;font-size:11px;text-align:center}'
    +'th:first-child{text-align:left}'
    +'td{padding:8px;font-size:11px;text-align:center;border-bottom:1px solid #f3f4f6}'
    +'td:first-child{text-align:left}'
    +'tr:hover{background:#f9fafb}'
    +'.footer{margin-top:28px;color:#9CA3AF;font-size:10px;text-align:center;border-top:1px solid #f3f4f6;padding-top:12px}'
    +'@media print{body{padding:16px}}'
    +'</style></head><body>'
    +'<h1>Folha de Ponto — '+f.nome+'</h1>'
    +'<p class="sub">'+formatarMesBR(mes)+'</p>'
    +'<div class="resumo">'
    +'<div><div class="label">Horas Normais</div><div class="valor">'+minParaHora(totalNormal)+'</div></div>'
    +'<div><div class="label">Horas Extras</div><div class="valor" style="color:'+(totalExtra>0?'#dc2626':'#16a34a')+'">'+(totalExtra>0?'+':'')+minParaHora(totalExtra)+'</div></div>'
    +'<div><div class="label">Dias Trabalhados</div><div class="valor">'+f.registros.length+'</div></div>'
    +'</div>'
    +'<table>'
    +'<thead><tr><th>Data</th><th>Entrada</th><th>S.Almoço</th><th>R.Almoço</th><th>Saída</th><th>Horas</th></tr></thead>'
    +'<tbody>'+linhasPDF+'</tbody>'
    +'</table>'
    +'<div class="footer">Gerado em '+new Date().toLocaleDateString('pt-BR')+' às '+new Date().toLocaleTimeString('pt-BR')+'</div>'
    +'</body></html>';

  var janela = window.open('', '_blank');
  janela.document.write(conteudoPDF);
  janela.document.close();
  setTimeout(function(){ janela.print(); }, 600);
}

function calcularNormalMin(r) {
  var entrada = horaEmMin(r.entrada);
  var saida   = horaEmMin(r.saida);
  var almoco  = (r.saidaAlmoco && r.retornoAlmoco)
    ? horaEmMin(r.retornoAlmoco) - horaEmMin(r.saidaAlmoco) : 60;
  return Math.min((saida - entrada) - almoco, 480);
}

function calcularExtraMin(r) {
  var entrada = horaEmMin(r.entrada);
  var saida   = horaEmMin(r.saida);
  var almoco  = (r.saidaAlmoco && r.retornoAlmoco)
    ? horaEmMin(r.retornoAlmoco) - horaEmMin(r.saidaAlmoco) : 60;
  return Math.max((saida - entrada) - almoco - 480, 0);
}

function horaEmMin(hora) {
  var partes = hora.split(':');
  return parseInt(partes[0]) * 60 + parseInt(partes[1]);
}

function minParaHora(minutos) {
  var h = Math.floor(minutos / 60);
  var m = minutos % 60;
  return h + 'h' + (m > 0 ? m + 'min' : '');
}

function formatarDataBR(data) {
  var partes = data.split('-');
  return partes[2] + '/' + partes[1] + '/' + partes[0];
}

function formatarMesBR(mes) {
  var meses = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho",
               "Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
  var p = mes.split("-");
  return meses[parseInt(p[1])-1] + " de " + p[0];
}

// ====== FIM FOLHA DE PONTO ======

// =========================================================
// ====== MÓDULO MARKETING ======
// =========================================================

var _leadsMarketing = [];
var _campanhasMarketing = [];

function renderHomeMarketing() {
  var conteudo = document.getElementById("conteudo");
  if (!conteudo) return;
  conteudo.style.display = "block";
  conteudo.innerHTML =
    '<div style="background:linear-gradient(135deg,#e91e63,#c2185b);padding:20px 16px 16px;display:flex;justify-content:space-between;align-items:center;gap:12px">'
    +'<div style="display:flex;align-items:center;gap:12px;min-width:0">'
    +avatarHTML(usuarioAtual, 48)
    +'<div style="min-width:0">'
    +'<p style="color:rgba(255,255,255,0.75);font-size:0.8rem;margin:0">Bem-vindo</p>'
    +'<h2 style="color:white;margin:4px 0 0;font-size:1.1rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+(usuarioAtual.nome||"")+'</h2>'
    +'<p style="color:rgba(255,255,255,0.7);font-size:0.75rem;margin:2px 0 0">📣 Marketing</p>'
    +'</div></div>'
    +'<button onclick="fazerLogout()" style="background:rgba(255,255,255,0.2);color:white;border:none;border-radius:10px;padding:8px 12px;font-size:0.8rem;cursor:pointer;flex-shrink:0">Sair</button>'
    +'</div>'
    +'<div style="padding:20px 16px;display:grid;grid-template-columns:1fr 1fr;gap:14px">'
    +'<div onclick="abrirTelaMarketing(\'leads\')" style="background:white;border-radius:16px;padding:22px 12px;text-align:center;box-shadow:0 2px 10px rgba(0,0,0,0.08);cursor:pointer;border-top:3px solid #e91e63">'
    +'<div style="font-size:2rem">🎯</div>'
    +'<div style="font-weight:700;margin-top:8px;color:#1F2937;font-size:0.95rem">Leads</div>'
    +'<div style="font-size:0.72rem;color:#9CA3AF;margin-top:4px">Cadastrar e listar</div>'
    +'</div>'
    +'<div onclick="abrirTelaMarketing(\'campanhas\')" style="background:white;border-radius:16px;padding:22px 12px;text-align:center;box-shadow:0 2px 10px rgba(0,0,0,0.08);cursor:pointer;border-top:3px solid #1a73e8">'
    +'<div style="font-size:2rem">📢</div>'
    +'<div style="font-weight:700;margin-top:8px;color:#1F2937;font-size:0.95rem">Campanhas</div>'
    +'<div style="font-size:0.72rem;color:#9CA3AF;margin-top:4px">Investimentos e canais</div>'
    +'</div>'
    +'<div onclick="abrirTelaMarketing(\'dashboard\')" style="background:white;border-radius:16px;padding:22px 12px;text-align:center;box-shadow:0 2px 10px rgba(0,0,0,0.08);cursor:pointer;border-top:3px solid #16a34a">'
    +'<div style="font-size:2rem">📊</div>'
    +'<div style="font-weight:700;margin-top:8px;color:#1F2937;font-size:0.95rem">Meu Dashboard</div>'
    +'<div style="font-size:0.72rem;color:#9CA3AF;margin-top:4px">Resumo do mês</div>'
    +'</div>'
    +'<div onclick="abrirTelaMarketing(\'participacao\')" style="background:white;border-radius:16px;padding:22px 12px;text-align:center;box-shadow:0 2px 10px rgba(0,0,0,0.08);cursor:pointer;border-top:3px solid #7c3aed">'
    +'<div style="font-size:2rem">💜</div>'
    +'<div style="font-weight:700;margin-top:8px;color:#1F2937;font-size:0.95rem">Minha Participação</div>'
    +'<div style="font-size:0.72rem;color:#9CA3AF;margin-top:4px">Seu % do lucro</div>'
    +'</div>'
    +'</div>'
    +'<div id="painelMarketing" style="padding:0 16px 24px"></div>';
}

function abrirTelaMarketing(tela) {
  var painel = document.getElementById("painelMarketing");
  if (!painel) return;
  var btnVoltar = '<div style="margin:6px 0 12px"><button onclick="renderHomeMarketing()" style="background:#F3F4F6;color:#374151;border:none;border-radius:10px;padding:8px 14px;font-size:0.8rem;font-weight:700;cursor:pointer">← Voltar</button></div>';
  painel.innerHTML = btnVoltar + '<div id="conteudo-marketing">Carregando...</div>';
  window.scrollTo(0, 0);
  var mes = getMesAtivo();
  var ano = mes.split("-")[0];
  var mesNum = mes.split("-")[1];

  if (tela === "leads") {
    renderTelaLeads(painel, btnVoltar, mes, ano, mesNum);
  } else if (tela === "campanhas") {
    renderTelaCampanhas(painel, btnVoltar, mes, ano, mesNum);
  } else if (tela === "dashboard") {
    renderTelaDashboardMarketing(painel, btnVoltar, mes, ano, mesNum);
  } else if (tela === "participacao") {
    renderTelaParticipacaoMarketing(painel, btnVoltar);
  }
}

// ── TELA LEADS ──
function renderTelaLeads(painel, btnVoltar, mes, ano, mesNum) {
  db.collection("leads").orderBy("dataCriacao","desc").get().then(function(snap) {
    _leadsMarketing = [];
    snap.forEach(function(d){ _leadsMarketing.push(Object.assign({id: d.id}, d.data())); });
    painel.innerHTML = btnVoltar + _htmlFormLead() + _htmlListaLeads("", "");
    window.scrollTo(0,0);
  }).catch(function(err) {
    painel.innerHTML = btnVoltar + '<div class="card"><p>Erro ao carregar leads: '+(err.message||err)+'</p></div>';
  });
}

function _htmlFormLead() {
  return '<div class="form-section">'
    +'<h3 style="color:#e91e63">🎯 Novo Lead</h3>'
    +'<label>Nome do Cliente</label><input type="text" id="leadNome" placeholder="Ex: João Silva"/>'
    +'<label>Telefone</label><input type="tel" id="leadTelefone" placeholder="Ex: (11) 99999-9999"/>'
    +'<label>Cidade</label><input type="text" id="leadCidade" placeholder="Ex: São Paulo"/>'
    +'<label>Tipo de Serviço de Interesse</label><input type="text" id="leadServico" placeholder="Ex: Instalação elétrica"/>'
    +'<label>Origem</label>'
    +'<select id="leadOrigem">'
    +'<option>Instagram</option><option>Google</option><option>Indicação</option>'
    +'<option>Placa de Obra</option><option>WhatsApp</option><option>Outro</option>'
    +'</select>'
    +'<label>Status</label>'
    +'<select id="leadStatus">'
    +'<option>Novo</option><option>Em Contato</option><option>Orçamento Enviado</option>'
    +'<option>Fechado</option><option>Perdido</option>'
    +'</select>'
    +'<label>Observações</label><textarea id="leadObs" rows="2" placeholder="Informações adicionais..."></textarea>'
    +'<button onclick="salvarLead()" style="background:linear-gradient(135deg,#e91e63,#c2185b);margin-top:8px">💾 Salvar Lead</button>'
    +'</div>';
}

function _htmlListaLeads(filtroStatus, filtroOrigem) {
  var filtros = '<div class="form-section" style="padding:14px">'
    +'<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">'
    +'<div><label style="margin-top:0">Filtrar por Status</label>'
    +'<select onchange="filtrarLeads(this.value, document.getElementById(\'filtLeadOrigem\').value)" id="filtLeadStatus">'
    +'<option value="">Todos</option><option>Novo</option><option>Em Contato</option>'
    +'<option>Orçamento Enviado</option><option>Fechado</option><option>Perdido</option>'
    +'</select></div>'
    +'<div><label style="margin-top:0">Filtrar por Origem</label>'
    +'<select onchange="filtrarLeads(document.getElementById(\'filtLeadStatus\').value, this.value)" id="filtLeadOrigem">'
    +'<option value="">Todas</option><option>Instagram</option><option>Google</option>'
    +'<option>Indicação</option><option>Placa de Obra</option><option>WhatsApp</option><option>Outro</option>'
    +'</select></div>'
    +'</div></div>';

  var lista = _leadsMarketing;
  if (filtroStatus) lista = lista.filter(function(l){ return l.status === filtroStatus; });
  if (filtroOrigem) lista = lista.filter(function(l){ return l.origem === filtroOrigem; });

  if (!lista.length) {
    return filtros + '<div class="card"><p style="color:#9CA3AF;text-align:center">Nenhum lead encontrado.</p></div>';
  }
  var corStatus = {
    "Novo":"#9CA3AF","Em Contato":"#1a73e8","Orçamento Enviado":"#fb8c00",
    "Fechado":"#16a34a","Perdido":"#dc2626"
  };
  var html = filtros + '<div class="form-section" style="padding:14px"><h3 style="color:#e91e63">📋 Leads ('+lista.length+')</h3>';
  lista.forEach(function(l){
    var cor = corStatus[l.status] || "#888";
    html += '<div style="background:#fafafa;border-radius:10px;padding:12px;margin-bottom:10px;border-left:4px solid '+cor+'">'
      +'<div style="display:flex;justify-content:space-between;align-items:flex-start">'
      +'<div style="font-weight:700;color:#1F2937">'+l.nome+'</div>'
      +'<span style="background:'+cor+';color:white;border-radius:10px;padding:2px 10px;font-size:0.72rem;white-space:nowrap">'+l.status+'</span>'
      +'</div>'
      +'<div style="font-size:0.8rem;color:#6B7280;margin-top:4px">📞 '+l.telefone+' | 🏙️ '+l.cidade+'</div>'
      +'<div style="font-size:0.8rem;color:#6B7280;margin-top:2px">🔧 '+l.servico+' | 📍 '+l.origem+'</div>'
      +(l.obs?'<div style="font-size:0.78rem;color:#9CA3AF;margin-top:4px">💬 '+l.obs+'</div>':'')
      +'</div>';
  });
  html += '</div>';
  return html;
}

function filtrarLeads(filtroStatus, filtroOrigem) {
  var painel = document.getElementById("painelMarketing");
  if (!painel) return;
  var btnVoltar = '<div style="margin:6px 0 12px"><button onclick="renderHomeMarketing()" style="background:#F3F4F6;color:#374151;border:none;border-radius:10px;padding:8px 14px;font-size:0.8rem;font-weight:700;cursor:pointer">← Voltar</button></div>';
  var novo = painel.innerHTML.indexOf('id="leadNome"') >= 0
    ? _htmlFormLead() + _htmlListaLeads(filtroStatus, filtroOrigem)
    : _htmlListaLeads(filtroStatus, filtroOrigem);
  painel.innerHTML = btnVoltar + novo;
  if (filtroStatus) { var el = document.getElementById("filtLeadStatus"); if(el) el.value = filtroStatus; }
  if (filtroOrigem) { var el2 = document.getElementById("filtLeadOrigem"); if(el2) el2.value = filtroOrigem; }
}

function salvarLead() {
  var nome     = (document.getElementById("leadNome").value||"").trim();
  var telefone = (document.getElementById("leadTelefone").value||"").trim();
  var cidade   = (document.getElementById("leadCidade").value||"").trim();
  var servico  = (document.getElementById("leadServico").value||"").trim();
  var origem   = document.getElementById("leadOrigem").value;
  var status   = document.getElementById("leadStatus").value;
  var obs      = (document.getElementById("leadObs").value||"").trim();
  if (!nome || !telefone) { alert("Preencha pelo menos Nome e Telefone!"); return; }
  var mes = getMesAtivo();
  var ano = mes.split("-")[0];
  var mesNum = mes.split("-")[1];
  var lead = {
    nome: nome, telefone: telefone, cidade: cidade, servico: servico,
    origem: origem, status: status, obs: obs,
    mes: mesNum, ano: ano, mesAno: mes,
    dataCriacao: new Date().toISOString(),
    criadoPor: usuarioAtual ? usuarioAtual.nome : ""
  };
  db.collection("leads").add(lead).then(function() {
    alert("Lead salvo com sucesso!");
    abrirTelaMarketing("leads");
  }).catch(function(e){ alert("Erro ao salvar: "+e.message); });
}

// ── TELA CAMPANHAS ──
function renderTelaCampanhas(painel, btnVoltar, mes, ano, mesNum) {
  db.collection("campanhas").orderBy("dataCriacao","desc").get().then(function(snap) {
    _campanhasMarketing = [];
    snap.forEach(function(d){ _campanhasMarketing.push(Object.assign({id: d.id}, d.data())); });
    painel.innerHTML = btnVoltar + _htmlFormCampanha() + _htmlListaCampanhas(mes);
    window.scrollTo(0,0);
  }).catch(function(err) {
    painel.innerHTML = btnVoltar + '<div class="card"><p>Erro ao carregar campanhas: '+(err.message||err)+'</p></div>';
  });
}

function _htmlFormCampanha() {
  return '<div class="form-section">'
    +'<h3 style="color:#1a73e8">📢 Nova Campanha</h3>'
    +'<label>Nome da Campanha</label><input type="text" id="campNome" placeholder="Ex: Campanha Verão 2025"/>'
    +'<label>Canal</label>'
    +'<select id="campCanal">'
    +'<option>Meta Ads</option><option>Google Ads</option>'
    +'<option>Instagram Orgânico</option><option>Outro</option>'
    +'</select>'
    +'<label>Mês/Ano de Referência</label><input type="month" id="campMesAno"/>'
    +'<label>Valor Investido (R$)</label><input type="number" id="campValor" placeholder="0.00" step="0.01" oninput="calcularCustoPorLead()"/>'
    +'<label>Quantidade de Leads Gerados</label><input type="number" id="campLeads" placeholder="0" min="0" oninput="calcularCustoPorLead()"/>'
    +'<div style="background:#e8f0fe;border-radius:10px;padding:10px;margin-top:8px">'
    +'<span style="font-size:0.82rem;color:#6B7280">Custo por lead: </span>'
    +'<strong id="custoPorLeadCalc" style="color:#1a73e8">R$ 0,00</strong>'
    +'</div>'
    +'<label>Observações</label><textarea id="campObs" rows="2" placeholder="Detalhes da campanha..."></textarea>'
    +'<button onclick="salvarCampanha()" style="background:linear-gradient(135deg,#1a73e8,#1557b0);margin-top:8px">💾 Salvar Campanha</button>'
    +'</div>';
}

function calcularCustoPorLead() {
  var val = parseFloat(document.getElementById("campValor").value)||0;
  var qtd = parseInt(document.getElementById("campLeads").value)||0;
  var cpl = qtd > 0 ? (val/qtd).toFixed(2) : "0,00";
  var el = document.getElementById("custoPorLeadCalc");
  if (el) el.textContent = "R$ "+cpl;
}

function _htmlListaCampanhas(filtroMes) {
  var lista = _campanhasMarketing;
  if (filtroMes) lista = lista.filter(function(c){ return c.mesAno === filtroMes; });

  var nomesMeses = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];
  var filtros = '<div class="form-section" style="padding:14px">'
    +'<label style="margin-top:0">Filtrar por Mês</label>'
    +'<input type="month" id="filtCampMes" value="'+(filtroMes||getMesAtivo())+'" onchange="filtrarCampanhas(this.value)"/>'
    +'</div>';

  if (!lista.length) {
    return filtros + '<div class="card"><p style="color:#9CA3AF;text-align:center">Nenhuma campanha encontrada.</p></div>';
  }

  var html = filtros + '<div class="form-section" style="padding:14px"><h3 style="color:#1a73e8">📋 Campanhas ('+lista.length+')</h3>';
  lista.forEach(function(c){
    var val = parseFloat(c.valorInvestido||0);
    var qtd = parseInt(c.leadsGerados||0);
    var cpl = qtd > 0 ? (val/qtd).toFixed(2) : "—";
    var label = c.mesAno ? getMesLabel(c.mesAno) : "—";
    html += '<div style="background:#fafafa;border-radius:10px;padding:12px;margin-bottom:10px;border-left:4px solid #1a73e8">'
      +'<div style="font-weight:700;color:#1F2937">'+c.nome+'</div>'
      +'<div style="font-size:0.8rem;color:#6B7280;margin-top:4px">📺 '+c.canal+' | 📅 '+label+'</div>'
      +'<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin-top:8px">'
      +'<div style="background:#e8f0fe;border-radius:8px;padding:8px;text-align:center"><div style="font-size:0.65rem;color:#888">Investido</div><div style="font-weight:700;color:#1a73e8;font-size:0.9rem">R$ '+val.toFixed(2)+'</div></div>'
      +'<div style="background:#e8f5e9;border-radius:8px;padding:8px;text-align:center"><div style="font-size:0.65rem;color:#888">Leads</div><div style="font-weight:700;color:#16a34a;font-size:0.9rem">'+qtd+'</div></div>'
      +'<div style="background:#fff8e1;border-radius:8px;padding:8px;text-align:center"><div style="font-size:0.65rem;color:#888">Custo/Lead</div><div style="font-weight:700;color:#fb8c00;font-size:0.9rem">R$ '+cpl+'</div></div>'
      +'</div>'
      +(c.obs?'<div style="font-size:0.78rem;color:#9CA3AF;margin-top:6px">💬 '+c.obs+'</div>':'')
      +'</div>';
  });
  html += '</div>';
  return html;
}

function filtrarCampanhas(filtroMes) {
  var painel = document.getElementById("painelMarketing");
  if (!painel) return;
  var btnVoltar = '<div style="margin:6px 0 12px"><button onclick="renderHomeMarketing()" style="background:#F3F4F6;color:#374151;border:none;border-radius:10px;padding:8px 14px;font-size:0.8rem;font-weight:700;cursor:pointer">← Voltar</button></div>';
  painel.innerHTML = btnVoltar + _htmlFormCampanha() + _htmlListaCampanhas(filtroMes);
  if (filtroMes) { var el = document.getElementById("filtCampMes"); if(el) el.value = filtroMes; }
}

function salvarCampanha() {
  var nome    = (document.getElementById("campNome").value||"").trim();
  var canal   = document.getElementById("campCanal").value;
  var mesAno  = document.getElementById("campMesAno").value || getMesAtivo();
  var valor   = parseFloat(document.getElementById("campValor").value)||0;
  var leads   = parseInt(document.getElementById("campLeads").value)||0;
  var obs     = (document.getElementById("campObs").value||"").trim();
  if (!nome || valor <= 0) { alert("Preencha pelo menos o Nome e o Valor Investido!"); return; }
  var partes = mesAno.split("-");
  var campanha = {
    nome: nome, canal: canal, mesAno: mesAno,
    mes: partes[1]||"", ano: partes[0]||"",
    valorInvestido: valor, leadsGerados: leads,
    custoPorLead: leads > 0 ? valor/leads : 0,
    obs: obs,
    dataCriacao: new Date().toISOString(),
    criadoPor: usuarioAtual ? usuarioAtual.nome : ""
  };
  db.collection("campanhas").add(campanha).then(function() {
    alert("Campanha salva com sucesso!");
    abrirTelaMarketing("campanhas");
  }).catch(function(e){ alert("Erro ao salvar: "+e.message); });
}

// ── TELA DASHBOARD MARKETING ──
function renderTelaDashboardMarketing(painel, btnVoltar, mes, ano, mesNum) {
  Promise.all([
    db.collection("leads").where("ano","==",ano).where("mes","==",mesNum).get(),
    db.collection("campanhas").where("ano","==",ano).where("mes","==",mesNum).get()
  ]).then(function(results) {
    var leads = []; results[0].forEach(function(d){ leads.push(d.data()); });
    var camps = []; results[1].forEach(function(d){ camps.push(d.data()); });

    var total      = leads.length;
    var fechados   = leads.filter(function(l){ return l.status==="Fechado"; }).length;
    var taxa       = total > 0 ? ((fechados/total)*100).toFixed(1) : "0.0";
    var totalInv   = 0; camps.forEach(function(c){ totalInv += parseFloat(c.valorInvestido||0); });

    var porCanal = {};
    camps.forEach(function(c){
      var canal = c.canal||"Outro";
      porCanal[canal] = (porCanal[canal]||0) + parseInt(c.leadsGerados||0);
    });
    var melhorCanal = "—", melhorQtd = 0;
    Object.keys(porCanal).forEach(function(k){
      if(porCanal[k]>melhorQtd){ melhorQtd=porCanal[k]; melhorCanal=k; }
    });

    var html = '<div class="form-section">'
      +'<h3 style="color:#16a34a">📊 Dashboard — '+getMesLabel(mes)+'</h3>'
      +'<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:4px">'
      +'<div style="background:#fce4ec;border-radius:12px;padding:14px;text-align:center">'
      +'<div style="font-size:0.68rem;color:#888;text-transform:uppercase;font-weight:600;margin-bottom:4px">Total de Leads</div>'
      +'<div style="font-size:2rem;font-weight:900;color:#e91e63">'+total+'</div>'
      +'</div>'
      +'<div style="background:#e8f5e9;border-radius:12px;padding:14px;text-align:center">'
      +'<div style="font-size:0.68rem;color:#888;text-transform:uppercase;font-weight:600;margin-bottom:4px">Fechados</div>'
      +'<div style="font-size:2rem;font-weight:900;color:#16a34a">'+fechados+'</div>'
      +'</div>'
      +'<div style="background:#e8f0fe;border-radius:12px;padding:14px;text-align:center">'
      +'<div style="font-size:0.68rem;color:#888;text-transform:uppercase;font-weight:600;margin-bottom:4px">Taxa de Conversão</div>'
      +'<div style="font-size:2rem;font-weight:900;color:#1a73e8">'+taxa+'%</div>'
      +'</div>'
      +'<div style="background:#fff8e1;border-radius:12px;padding:14px;text-align:center">'
      +'<div style="font-size:0.68rem;color:#888;text-transform:uppercase;font-weight:600;margin-bottom:4px">Investido</div>'
      +'<div style="font-size:1.3rem;font-weight:900;color:#fb8c00">R$ '+totalInv.toFixed(2)+'</div>'
      +'</div>'
      +'</div>'
      +'<div style="background:#f0fdf4;border-radius:12px;padding:14px;margin-top:10px;text-align:center">'
      +'<div style="font-size:0.72rem;color:#888;text-transform:uppercase;font-weight:600">Melhor Canal do Mês</div>'
      +'<div style="font-size:1.1rem;font-weight:800;color:#16a34a;margin-top:4px">'+melhorCanal+(melhorQtd>0?' — '+melhorQtd+' leads':'')+'</div>'
      +'</div>'
      +'</div>';

    painel.innerHTML = btnVoltar + html;
    window.scrollTo(0,0);
  }).catch(function(err) {
    painel.innerHTML = btnVoltar + '<div class="card"><p>Erro ao carregar dashboard: '+(err.message||err)+'</p></div>';
  });
}

// ── TELA PARTICIPAÇÃO MARKETING ──
function renderTelaParticipacaoMarketing(painel, btnVoltar) {
  var d = _calcularSobraProlabore();
  var lucroLiquido = d.sobra > 0 ? d.sobra : 0;
  var participacao = lucroLiquido * 0.10;
  var mes = getMesAtivo();
  var ano = mes.split("-")[0];
  var mesNum = mes.split("-")[1];

  painel.innerHTML = btnVoltar + '<div class="card"><p>Carregando...</p></div>';

  Promise.all([
    db.collection("configMarketing").where("mes","==",mesNum).where("ano","==",ano).get(),
    db.collection("campanhas").where("mes","==",mesNum).where("ano","==",ano).get()
  ]).then(function(results) {
    var cfgSnap  = results[0];
    var campSnap = results[1];

    var verbaMensal = 0;
    if (!cfgSnap.empty) verbaMensal = parseFloat(cfgSnap.docs[0].data().verbaMensal || 0);

    var jaInvestido = 0;
    campSnap.forEach(function(doc){ jaInvestido += parseFloat(doc.data().valorInvestido || 0); });

    var disponivel = verbaMensal - jaInvestido;
    var pctUsado   = verbaMensal > 0 ? Math.min((jaInvestido / verbaMensal) * 100, 100) : 0;
    var corDisp    = disponivel < 0 ? "#dc2626" : "#16a34a";

    // Lista de gastos já lançados no mês
    var gastosHTML = '';
    campSnap.forEach(function(doc) {
      var c = doc.data();
      gastosHTML += '<div style="display:flex;justify-content:space-between;align-items:center;padding:7px 0;border-bottom:1px solid #ede9fe">'
        +'<div style="min-width:0">'
        +'<div style="font-size:0.82rem;font-weight:700;color:#374151;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+(c.nome||'Gasto')+'</div>'
        +'<div style="font-size:0.72rem;color:#9CA3AF">'+(c.canal||'')+'</div>'
        +'</div>'
        +'<strong style="color:#e91e63;font-size:0.9rem;flex-shrink:0;margin-left:8px">R$ '+parseFloat(c.valorInvestido||0).toFixed(2)+'</strong>'
        +'</div>';
    });
    if (!gastosHTML) gastosHTML = '<p style="color:#9CA3AF;font-size:0.8rem;text-align:center;margin:6px 0">Nenhum gasto registrado neste mês.</p>';

    var htmlVerba = '<div style="background:#faf5ff;border-radius:12px;padding:16px;margin-top:12px;border:2px solid #e9d5ff">'
      +'<h4 style="margin:0 0 12px;color:#7c3aed;font-size:0.95rem">💰 Verba do Mês</h4>'
      +'<div style="margin-bottom:8px;font-size:0.88rem"><span style="color:#6B7280">Limite liberado:</span> <strong style="color:#1F2937">R$ '+verbaMensal.toFixed(2)+'</strong></div>'
      +'<div style="margin-bottom:8px;font-size:0.88rem"><span style="color:#6B7280">Já investido:</span> <strong style="color:#e91e63">R$ '+jaInvestido.toFixed(2)+'</strong></div>'
      +'<div style="margin-bottom:10px;font-size:0.88rem"><span style="color:#6B7280">Disponível:</span> <strong style="color:'+corDisp+'">R$ '+disponivel.toFixed(2)+'</strong></div>'
      +'<div style="background:#E5E7EB;border-radius:8px;height:12px;overflow:hidden;margin-bottom:4px">'
      +'<div style="background:linear-gradient(90deg,#e91e63,#c2185b);height:100%;border-radius:8px;width:'+pctUsado.toFixed(0)+'%;transition:width 0.4s"></div>'
      +'</div>'
      +'<div style="font-size:0.72rem;color:#9CA3AF;text-align:right;margin-bottom:10px">'+pctUsado.toFixed(0)+'% utilizado</div>'
      +(disponivel < 0
        ? '<div style="background:#fef2f2;border-radius:8px;padding:8px 10px;margin-bottom:10px;border-left:3px solid #dc2626"><p style="margin:0;font-size:0.8rem;color:#dc2626;font-weight:700">⚠️ Verba estourada! R$ '+Math.abs(disponivel).toFixed(2)+' além do limite.</p></div>'
        : '')
      +'<button onclick="abrirFormGastoVerba()" style="background:linear-gradient(135deg,#e91e63,#c2185b);color:white;border:none;border-radius:10px;padding:10px 16px;font-size:0.85rem;font-weight:700;cursor:pointer;width:100%;margin-bottom:12px">💸 Registrar Gasto</button>'
      +'<div id="formGastoVerba"></div>'
      +'<div style="border-top:1px solid #ede9fe;padding-top:10px;margin-top:2px">'
      +'<div style="font-size:0.75rem;font-weight:700;color:#7c3aed;text-transform:uppercase;margin-bottom:6px">Gastos do mês</div>'
      + gastosHTML
      +'</div>'
      +'</div>';

    var html = '<div class="form-section">'
      +'<h3 style="color:#7c3aed">💜 Minha Participação — '+getMesLabel(mes)+'</h3>'
      + htmlVerba
      +'<div style="background:#f5f3ff;border-radius:12px;padding:16px;margin-top:12px;border:2px solid #ddd6fe">'
      +'<div style="margin-bottom:10px">'
      +'<div style="font-size:0.78rem;color:#6B7280;font-weight:600;text-transform:uppercase;margin-bottom:2px">Lucro Líquido do Mês</div>'
      +'<div style="font-size:1.5rem;font-weight:800;color:#1F2937">R$ '+lucroLiquido.toFixed(2)+'</div>'
      +'</div>'
      +'<div style="margin-bottom:10px">'
      +'<div style="font-size:0.78rem;color:#6B7280;font-weight:600;text-transform:uppercase;margin-bottom:2px">Sua Porcentagem</div>'
      +'<div style="font-size:1.5rem;font-weight:800;color:#7c3aed">10%</div>'
      +'</div>'
      +'<hr style="border:none;border-top:2px dashed #ddd6fe;margin:12px 0"/>'
      +'<div>'
      +'<div style="font-size:0.78rem;color:#6B7280;font-weight:600;text-transform:uppercase;margin-bottom:2px">Valor a Receber</div>'
      +'<div style="font-size:2.2rem;font-weight:900;color:#7c3aed">R$ '+participacao.toFixed(2)+'</div>'
      +'</div>'
      +'</div>'
      +'<div style="background:#fff8e1;border-radius:10px;padding:12px;margin-top:10px;border-left:3px solid #fb8c00">'
      +'<p style="margin:0;font-size:0.8rem;color:#92400e">📌 Este valor é calculado automaticamente com base no lucro registrado no módulo Financeiro. Somente leitura.</p>'
      +'</div>'
      +'</div>';

    painel.innerHTML = btnVoltar + html;
    window.scrollTo(0,0);
  }).catch(function(err) {
    painel.innerHTML = btnVoltar + '<div class="card"><p>Erro ao carregar: '+(err.message||err)+'</p></div>';
  });
}

function abrirFormGastoVerba() {
  var div = document.getElementById("formGastoVerba");
  if (!div) return;
  var mes = getMesAtivo();
  div.innerHTML = '<div style="background:#fff;border-radius:10px;padding:14px;margin-bottom:10px;border:1px solid #ddd6fe">'
    +'<div style="font-size:0.8rem;font-weight:700;color:#7c3aed;margin-bottom:10px">💸 Novo Gasto</div>'
    +'<label style="font-size:0.78rem;color:#6B7280;font-weight:600;display:block;margin-bottom:4px">Descrição</label>'
    +'<input type="text" id="gastoDesc" placeholder="Ex: Impulsionamento Instagram" style="width:100%;box-sizing:border-box;padding:8px 10px;border-radius:8px;border:1px solid #E5E7EB;font-family:Inter,sans-serif;font-size:0.85rem;margin-bottom:8px"/>'
    +'<label style="font-size:0.78rem;color:#6B7280;font-weight:600;display:block;margin-bottom:4px">Canal</label>'
    +'<select id="gastoCanal" style="width:100%;box-sizing:border-box;padding:8px 10px;border-radius:8px;border:1px solid #E5E7EB;font-family:Inter,sans-serif;font-size:0.85rem;margin-bottom:8px">'
    +'<option>Meta Ads</option><option>Google Ads</option><option>Instagram</option>'
    +'<option>WhatsApp</option><option>Indicação</option><option>Outro</option>'
    +'</select>'
    +'<label style="font-size:0.78rem;color:#6B7280;font-weight:600;display:block;margin-bottom:4px">Valor gasto (R$)</label>'
    +'<input type="number" id="gastoValor" placeholder="0.00" min="0" step="0.01" style="width:100%;box-sizing:border-box;padding:8px 10px;border-radius:8px;border:1px solid #E5E7EB;font-family:Inter,sans-serif;font-size:0.85rem;margin-bottom:10px"/>'
    +'<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">'
    +'<button onclick="salvarGastoVerba()" style="background:linear-gradient(135deg,#e91e63,#c2185b);color:white;border:none;border-radius:8px;padding:9px;font-size:0.82rem;font-weight:700;cursor:pointer">💾 Salvar</button>'
    +'<button onclick="document.getElementById(\'formGastoVerba\').innerHTML=\'\'" style="background:#F3F4F6;color:#374151;border:none;border-radius:8px;padding:9px;font-size:0.82rem;font-weight:700;cursor:pointer">Cancelar</button>'
    +'</div>'
    +'</div>';
  div.scrollIntoView({ behavior: "smooth" });
}

function salvarGastoVerba() {
  var desc  = ((document.getElementById("gastoDesc") || {}).value || "").trim();
  var canal = (document.getElementById("gastoCanal") || {}).value || "Outro";
  var valor = parseFloat((document.getElementById("gastoValor") || {}).value);
  if (!desc || isNaN(valor) || valor <= 0) {
    alert("Preencha a descrição e o valor do gasto.");
    return;
  }
  var mes    = getMesAtivo();
  var partes = mes.split("-");
  var ano    = partes[0];
  var mesNum = partes[1];
  var gasto = {
    nome: desc,
    canal: canal,
    mesAno: mes,
    mes: mesNum,
    ano: ano,
    valorInvestido: valor,
    leadsGerados: 0,
    custoPorLead: 0,
    obs: "",
    dataCriacao: new Date().toISOString(),
    criadoPor: usuarioAtual ? usuarioAtual.nome : "",
    tipoLancamento: "gasto_verba"
  };
  var btn = document.querySelector("#formGastoVerba button");
  if (btn) { btn.disabled = true; btn.textContent = "Salvando..."; }
  db.collection("campanhas").add(gasto)
    .then(function() {
      abrirTelaMarketing("participacao");
    })
    .catch(function(err) {
      alert("Erro ao salvar gasto: " + (err.message || err));
      if (btn) { btn.disabled = false; btn.textContent = "💾 Salvar"; }
    });
}

// ── PAINEL MARKETING ADMIN (master/dono/financeiro) ──
function abrirModuloMarketing() {
  var conteudo = document.getElementById("conteudo");
  var conteudoInterno = document.getElementById("conteudo-interno");
  if (!conteudo || !conteudoInterno) return;
  conteudo.style.display = "block";
  document.querySelectorAll(".pagina").forEach(function(p){ p.classList.remove("ativa"); });
  conteudoInterno.innerHTML = '<div class="card"><p>Carregando dados de marketing...</p></div>';

  var mes    = getMesAtivo();
  var ano    = mes.split("-")[0];
  var mesNum = mes.split("-")[1];

  var podeDefinirVerba = (usuarioAtual && (
    usuarioAtual.perfil === "master" ||
    usuarioAtual.perfil === "financeiro" ||
    usuarioAtual.perfil === "dono"
  ));

  Promise.all([
    db.collection("leads").where("ano","==",ano).where("mes","==",mesNum).get(),
    db.collection("campanhas").where("ano","==",ano).where("mes","==",mesNum).get(),
    db.collection("configMarketing").where("mes","==",mesNum).where("ano","==",ano).get()
  ]).then(function(results) {
    var leadsSnap = results[0];
    var campSnap  = results[1];
    var cfgSnap   = results[2];

    var leads = []; leadsSnap.forEach(function(d){ leads.push(d.data()); });
    var camps = []; campSnap.forEach(function(d){ camps.push(d.data()); });

    var verbaMensal = 0;
    if (!cfgSnap.empty) verbaMensal = parseFloat(cfgSnap.docs[0].data().verbaMensal || 0);

    // ── Cálculos Card 1 — Verba
    var totalInvest = 0;
    camps.forEach(function(c){ totalInvest += parseFloat(c.valorInvestido || 0); });
    var disponivel = verbaMensal - totalInvest;
    var pctUsado   = verbaMensal > 0 ? Math.min((totalInvest / verbaMensal) * 100, 100) : 0;
    var corDisp    = disponivel < 0 ? "#dc2626" : "#16a34a";

    // ── Cálculos Card 2 — Por Canal
    var porCanal = {};
    camps.forEach(function(c){
      var canal = c.canal || "Outro";
      porCanal[canal] = (porCanal[canal] || 0) + parseFloat(c.valorInvestido || 0);
    });

    // ── Cálculos Card 3 — ROI
    var totalLeads        = leads.length;
    var leadsFechados     = leads.filter(function(l){ return l.status === "Fechado"; }).length;
    var totalLeadsGerados = 0;
    camps.forEach(function(c){ totalLeadsGerados += parseInt(c.leadsGerados || 0); });
    var taxaConv       = totalLeads > 0 ? ((leadsFechados / totalLeads) * 100).toFixed(1) : "0.0";
    var custoPorLead   = totalLeadsGerados > 0 ? (totalInvest / totalLeadsGerados).toFixed(2) : "0.00";
    var custoPorCliente= leadsFechados > 0 ? (totalInvest / leadsFechados).toFixed(2) : "0.00";

    // ── Cálculos Card 4 — Participação
    var d = _calcularSobraProlabore();
    var lucroLiquido    = d.sobra > 0 ? d.sobra : 0;
    var participacaoMkt = lucroLiquido * 0.10;

    // ── HTML Card 2 — Canais
    var canaisHTML = Object.keys(porCanal).length > 0
      ? Object.keys(porCanal).map(function(k){
          return '<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid #F3F4F6">'
            +'<span style="font-size:0.88rem;color:#374151;font-weight:600">'+k+'</span>'
            +'<span style="font-weight:800;color:#1a73e8">R$ '+porCanal[k].toFixed(2)+'</span>'
            +'</div>';
        }).join('')
      : '<p style="color:#9CA3AF;font-size:0.85rem;text-align:center;margin:4px 0">Nenhuma campanha registrada neste mês.</p>';

    var btnVerba = podeDefinirVerba
      ? '<button onclick="abrirFormVerbaMensal()" style="background:linear-gradient(135deg,#7c3aed,#6d28d9);color:white;border:none;border-radius:10px;padding:10px 16px;font-size:0.85rem;font-weight:700;cursor:pointer;width:100%;margin-top:12px">⚙️ Definir Verba do Mês</button>'
      : '';

    var html = '<div style="padding:0 0 8px">'
      +'<div style="display:flex;align-items:center;gap:10px;margin-bottom:16px">'
      +'<button onclick="voltarMenuPrincipal()" style="background:#F3F4F6;color:#374151;border:none;border-radius:10px;padding:8px 14px;font-size:0.8rem;font-weight:700;cursor:pointer">← Voltar</button>'
      +'<h2 style="margin:0;color:#e91e63;font-size:1.1rem">📣 Marketing — '+getMesLabel(mes)+'</h2>'
      +'</div>'

      // Card 1 — Verba
      +'<div class="card" style="border-left:4px solid #7c3aed">'
      +'<h3 style="color:#7c3aed;margin-bottom:12px">💰 Verba do Mês</h3>'
      +'<div style="margin-bottom:8px;font-size:0.9rem"><span style="color:#6B7280">Limite liberado:</span> <strong style="color:#1F2937">R$ '+verbaMensal.toFixed(2)+'</strong></div>'
      +'<div style="margin-bottom:8px;font-size:0.9rem"><span style="color:#6B7280">Já investido:</span> <strong style="color:#e91e63">R$ '+totalInvest.toFixed(2)+'</strong></div>'
      +'<div style="margin-bottom:10px;font-size:0.9rem"><span style="color:#6B7280">Saldo disponível:</span> <strong style="color:'+corDisp+'">R$ '+disponivel.toFixed(2)+'</strong></div>'
      +'<div style="background:#E5E7EB;border-radius:8px;height:12px;overflow:hidden;margin-bottom:4px">'
      +'<div style="background:linear-gradient(90deg,#e91e63,#c2185b);height:100%;border-radius:8px;width:'+pctUsado.toFixed(0)+'%;transition:width 0.4s"></div>'
      +'</div>'
      +'<div style="font-size:0.72rem;color:#9CA3AF;text-align:right">'+pctUsado.toFixed(0)+'% utilizado</div>'
      +(disponivel < 0
        ? '<div style="background:#fef2f2;border-radius:8px;padding:8px 10px;margin-top:8px;border-left:3px solid #dc2626"><p style="margin:0;font-size:0.8rem;color:#dc2626;font-weight:700">⚠️ Verba estourada!</p></div>'
        : '')
      + btnVerba
      +'</div>'

      // Card 2 — Canais
      +'<div class="card" style="border-left:4px solid #1a73e8">'
      +'<h3 style="color:#1a73e8;margin-bottom:12px">📡 Investimentos por Canal</h3>'
      + canaisHTML
      +'</div>'

      // Card 3 — ROI
      +'<div class="card" style="border-left:4px solid #16a34a">'
      +'<h3 style="color:#16a34a;margin-bottom:12px">📈 Retorno do Investimento</h3>'
      +'<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px">'
      +'<div style="background:#e8f5e9;border-radius:10px;padding:12px;text-align:center"><div style="font-size:0.7rem;color:#888;text-transform:uppercase;font-weight:600">Leads Gerados</div><div style="font-size:1.6rem;font-weight:900;color:#16a34a">'+totalLeads+'</div></div>'
      +'<div style="background:#dcfce7;border-radius:10px;padding:12px;text-align:center"><div style="font-size:0.7rem;color:#888;text-transform:uppercase;font-weight:600">Fechados</div><div style="font-size:1.6rem;font-weight:900;color:#15803d">'+leadsFechados+'</div></div>'
      +'</div>'
      +'<div style="margin-bottom:8px;font-size:0.9rem"><span style="color:#6B7280">Taxa de conversão:</span> <strong style="color:#16a34a">'+taxaConv+'%</strong></div>'
      +'<div style="margin-bottom:8px;font-size:0.9rem"><span style="color:#6B7280">Custo por lead:</span> <strong style="color:#1F2937">R$ '+custoPorLead+'</strong></div>'
      +'<div style="font-size:0.9rem"><span style="color:#6B7280">Custo por cliente fechado:</span> <strong style="color:#1F2937">R$ '+custoPorCliente+'</strong></div>'
      +'</div>'

      // Card 4 — Participação
      +'<div class="card" style="border-left:4px solid #7c3aed;background:linear-gradient(135deg,#faf5ff,#f3e8ff)">'
      +'<h3 style="color:#7c3aed;margin-bottom:12px">💜 Participação do Sócio Marketing</h3>'
      +'<div style="margin-bottom:8px;font-size:0.9rem"><span style="color:#6B7280">Lucro líquido do mês:</span> <strong style="color:#1F2937">R$ '+lucroLiquido.toFixed(2)+'</strong></div>'
      +'<div style="margin-bottom:8px;font-size:0.9rem"><span style="color:#6B7280">Participação (10%):</span> <strong style="color:#7c3aed;font-size:1.1rem">R$ '+participacaoMkt.toFixed(2)+'</strong></div>'
      +'<div style="background:#fce4ec;border-radius:10px;padding:10px;margin-top:10px;border-left:3px solid #e91e63">'
      +'<p style="margin:0;font-size:0.82rem;color:#c2185b;font-weight:600">⚠️ Atenção: descontar R$ '+participacaoMkt.toFixed(2)+' na distribuição de lucro dos sócios.</p>'
      +'</div></div>'

      // Div para o formulário de verba (injetado dinamicamente)
      +'<div id="formVerbaMensal"></div>'
      +'</div>';

    conteudoInterno.innerHTML = html;
    window.scrollTo(0,0);
  }).catch(function(err) {
    conteudoInterno.innerHTML = '<div class="card"><h2>Erro ao carregar marketing</h2><p>'+(err&&err.message?err.message:err)+'</p></div>';
  });
}

// ── FORMULÁRIO DEFINIR VERBA ──
function abrirFormVerbaMensal() {
  var div = document.getElementById("formVerbaMensal");
  if (!div) return;
  var mes = getMesAtivo();
  div.innerHTML = '<div class="form-section" style="margin-top:4px">'
    +'<h3 style="color:#7c3aed">⚙️ Definir Verba do Mês</h3>'
    +'<label>Mês/Ano</label>'
    +'<input type="month" id="inputVerbaMes" value="'+mes+'"/>'
    +'<label>Verba liberada para marketing (R$)</label>'
    +'<input type="number" id="inputVerba" placeholder="Ex: 2000.00" min="0" step="0.01"/>'
    +'<button onclick="salvarVerbaMensal()" style="background:linear-gradient(135deg,#7c3aed,#6d28d9);margin-top:8px">💾 Salvar Verba</button>'
    +'<button onclick="document.getElementById(\'formVerbaMensal\').innerHTML=\'\'" style="background:#F3F4F6;color:#374151;margin-top:6px">Cancelar</button>'
    +'</div>';
  div.scrollIntoView({ behavior: "smooth" });
}

function salvarVerbaMensal() {
  var mesVal = (document.getElementById("inputVerbaMes") || {}).value || "";
  var verba  = parseFloat((document.getElementById("inputVerba") || {}).value);
  if (!mesVal || isNaN(verba) || verba < 0) {
    alert("Preencha o mês e o valor da verba corretamente.");
    return;
  }
  var ano    = mesVal.split("-")[0];
  var mesNum = mesVal.split("-")[1];

  db.collection("configMarketing")
    .where("mes","==",mesNum)
    .where("ano","==",ano)
    .get()
    .then(function(snap) {
      var data = {
        mes: mesNum,
        ano: ano,
        mesAno: mesVal,
        verbaMensal: verba,
        atualizadoEm: new Date().toISOString()
      };
      if (!snap.empty) {
        return db.collection("configMarketing").doc(snap.docs[0].id).set(data);
      } else {
        return db.collection("configMarketing").add(data);
      }
    })
    .then(function() {
      alert("Verba definida com sucesso!");
      abrirModuloMarketing();
    })
    .catch(function(err) {
      alert("Erro ao salvar: " + (err.message || err));
    });
}

// ====== FIM MÓDULO MARKETING ======

window.onload = function() {
  firebase.auth().signInAnonymously()
    .then(function() {
      criarUsuarioMasterSeNaoExistir();
      document.getElementById("telaLogin").style.display = "flex";
      var barraUsuario = document.getElementById("barraUsuario");
      if (barraUsuario) barraUsuario.style.display = "none";
    })
    .catch(function(e) {
      console.error("Erro ao conectar Firebase:", e);
    });
};

if("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js");
}