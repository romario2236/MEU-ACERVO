// ============================================================================
// 1. FIREBASE & CONFIGURAÇÕES
// ============================================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js";
import { 
    getFirestore, collection, addDoc, getDocs, onSnapshot, 
    updateDoc, doc, deleteDoc, initializeFirestore, 
    persistentLocalCache, persistentMultipleTabManager 
} from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";
import { 
    getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut 
} from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyAH-7clKFuTdisyN4fNxGd1JTicX3ZWJnw",
  authDomain: "meu-acervo-b8eaf.firebaseapp.com",
  projectId: "meu-acervo-b8eaf",
  storageBucket: "meu-acervo-b8eaf.firebasestorage.app",
  messagingSenderId: "397695115084",
  appId: "1:397695115084:web:13b5ffc8ca61e1fe7879e9",
  measurementId: "G-CE6CSXTGMN"
};

const app = initializeApp(firebaseConfig);
const db = initializeFirestore(app, {
    localCache: persistentLocalCache({tabManager: persistentMultipleTabManager()})
});
const auth = getAuth(app);


// ============================================================================
// 2. VARIÁVEIS DE ESTADO E REFERÊNCIAS DO DOM
// ============================================================================
let acervo = [];
let idAbertoNoModal = "";
let resultadosAPI = [];
let fonteAtualAPI = "jikan";

let filtroTexto = "";
let filtroTipo = "Todos";
let filtroListaAtiva = "Todas";
let mostrarAdulto = false; 
let pausarRedraw = false; 

let itensPorPagina = 24; 
let itensCarregados = 0;
let listaAtualFiltrada = [];
let carregandoScroll = false;

const conteinerMangas = document.getElementById("lista-mangas");
const barraPesquisa = document.getElementById("barra-pesquisa");
const modalFundo = document.getElementById("modal-fundo");
const modalFormFundo = document.getElementById("modal-form-fundo");
const formulario = document.getElementById("form-nova-obra");


// ============================================================================
// 3. AUTENTICAÇÃO E LOGIN
// ============================================================================
const telaLogin = document.getElementById("tela-login");
const formLogin = document.getElementById("form-login");
const loginErro = document.getElementById("login-erro");

onAuthStateChanged(auth, (user) => {
    if (user) {
        if(telaLogin) telaLogin.style.display = "none";
        carregarAcervo(); 
    } else {
        if(telaLogin) telaLogin.style.display = "flex";
        acervo = []; 
        aplicarFiltros();
    }
});

if(formLogin) {
    formLogin.addEventListener("submit", async (e) => {
        e.preventDefault();
        const email = document.getElementById("login-email").value;
        const senha = document.getElementById("login-senha").value;
        const btn = document.getElementById("btn-entrar");
        
        btn.innerHTML = '<i class="ph ph-spinner-gap"></i> Entrando...';
        loginErro.style.display = "none";

        try {
            await signInWithEmailAndPassword(auth, email, senha);
        } catch (error) {
            loginErro.innerText = "E-mail ou senha incorretos.";
            loginErro.style.display = "block";
            console.error(error);
        } finally {
            btn.innerHTML = '<i class="ph ph-sign-in"></i> Entrar';
        }
    });
}

window.fazerLogout = () => { signOut(auth); };


// ============================================================================
// 4. COMUNICAÇÃO COM O BANCO DE DADOS (CRUD)
// ============================================================================
function carregarAcervo() {
    onSnapshot(collection(db, "mangas"), (snapshot) => {
        acervo = [];
        snapshot.forEach(doc => {
            let obra = doc.data();
            obra.idFirebase = doc.id;
            acervo.push(obra);
        });
        
        if (pausarRedraw) {
            pausarRedraw = false;
            return; 
        }

        aplicarFiltros(); 
        if (idAbertoNoModal && modalFundo.style.display === "flex") window.abrirModal(idAbertoNoModal);
    });
}

formulario.addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("input-id-firebase").value;
    const btn = formulario.querySelector('.btn-salvar');
    btn.innerHTML = '<i class="ph ph-spinner-gap"></i> Salvando...';
    
    // Processamento de links e listas
    const linksArray = [];
    document.querySelectorAll('.link-row').forEach(row => {
        const nome = row.querySelector('.link-name-input').value.trim();
        const url = row.querySelector('.link-url-input').value.trim();
        if (url) linksArray.push(nome ? `${nome} | ${url}` : url);
    });

    let listasArray = ["Geral"];
    try { 
        listasArray = JSON.parse(document.getElementById("input-lista").value); 
    } catch(err) { 
        listasArray = [document.getElementById("input-lista").value || "Geral"]; 
    }

    const ehAdulto = document.getElementById("input-adulto") ? document.getElementById("input-adulto").checked : false;

    // Objeto da obra consolidado
    const obra = {
        titulo: document.getElementById("input-titulo").value.trim() || "",
        titulosAlternativos: document.getElementById("input-titulos-alt").value || "",
        generos: document.getElementById("input-generos").value || "",
        tipo: document.getElementById("input-tipo").value || "Mangá",
        nota: parseFloat(document.getElementById("input-nota").value) || 5,
        capa: document.getElementById("input-capa").value || "",
        sinopse: document.getElementById("input-sinopse").value || "",
        diario: document.getElementById("input-diario") ? document.getElementById("input-diario").value : "",
        status: document.getElementById("input-status").value || "Em Andamento",
        capitulo: document.getElementById("input-capitulo").value || "0",
        meuStatus: document.getElementById("input-meu-status") ? document.getElementById("input-meu-status").value : "Lendo",
        capituloAnterior: document.getElementById("input-cap-anterior") ? (document.getElementById("input-cap-anterior").value || "0") : "0", 
        listasPersonalizadas: listasArray, 
        listaPersonalizada: listasArray[0] || "Geral", 
        linksLeitura: linksArray,
        adulto: ehAdulto 
    };

    const executarSalvamento = async () => {
        btn.innerHTML = '<i class="ph ph-spinner-gap ph-spin"></i> Salvando...';
        try {
            if (id) {
                await updateDoc(doc(db, "mangas", id), obra);
                window.mostrarToast("Obra atualizada com sucesso!", "success");
                fecharModalForm();
                setTimeout(() => { window.abrirModal(id); }, 100); 
            } else {
                const docRef = await addDoc(collection(db, "mangas"), obra);
                window.mostrarToast("Obra adicionada com sucesso!", "success");
                fecharModalForm();
                setTimeout(() => { window.abrirModal(docRef.id); }, 100);
            }
        } catch(err) {
            window.mostrarToast("Erro ao salvar no banco!", "error");
            console.error(err);
        } finally {
            btn.innerHTML = '<i class="ph ph-cloud-arrow-up"></i> Salvar na Nuvem';
        }
    };

    // Sistema de verificação de duplicatas
    let nomesDigitados = [obra.titulo.toLowerCase().trim()];
    if (obra.titulosAlternativos) {
        const altsDigitados = obra.titulosAlternativos.split(',').map(n => n.toLowerCase().trim()).filter(Boolean);
        nomesDigitados = nomesDigitados.concat(altsDigitados);
    }
    nomesDigitados = nomesDigitados.filter(Boolean);

    let nomeConflitante = "";
    let obraOriginal = null;

    const existeConflito = acervo.some(item => {
        if (id && item.idFirebase === id) return false;

        let nomesDoItem = [(item.titulo || "").toLowerCase().trim()];
        if (item.titulosAlternativos) {
            const altsItem = item.titulosAlternativos.split(',').map(n => n.toLowerCase().trim()).filter(Boolean);
            nomesDoItem = nomesDoItem.concat(altsItem);
        }

        const achouBatida = nomesDigitados.some(nomeDig => {
            if (nomesDoItem.includes(nomeDig)) {
                nomeConflitante = nomeDig;
                return true;
            }
            return false;
        });

        if (achouBatida) {
            obraOriginal = item;
            return true;
        }
        return false;
    });

    if (existeConflito) {
        document.getElementById('texto-duplicata').innerHTML = `O nome <strong style="color: #ef4444;">"${nomeConflitante}"</strong> já está registrado na obra <strong style="color: #3b82f6;">"${obraOriginal.titulo}"</strong>.`;
        document.getElementById('capa-duplicata').src = obraOriginal.capa || 'https://via.placeholder.com/140x200/1a1a1a/60a5fa?text=Sem+Capa';
        
        const modalAviso = document.getElementById('modal-duplicata-fundo');
        modalAviso.style.display = 'flex';

        document.getElementById('btn-cancelar-duplicata').onclick = () => {
            modalAviso.style.display = 'none';
            btn.innerHTML = '<i class="ph ph-cloud-arrow-up"></i> Salvar na Nuvem';
        };

        document.getElementById('btn-confirmar-duplicata').onclick = () => {
            modalAviso.style.display = 'none';
            executarSalvamento(); 
        };
        return; 
    }

    executarSalvamento();
});


// ============================================================================
// 5. INTERFACE, FILTROS E PAGINAÇÃO
// ============================================================================
function obterTodasAsListas() {
    let todas = [];
    acervo.forEach(o => {
        if (Array.isArray(o.listasPersonalizadas)) todas.push(...o.listasPersonalizadas);
        else if (typeof o.listaPersonalizada === 'string') todas.push(o.listaPersonalizada);
    });
    return [...new Set(todas.map(l => l.trim()).filter(l => l !== "" && l !== "Geral" && l !== "_LIST_MARKER_"))].sort();
}

function atualizarBotoesListas() {
    const container = document.getElementById("container-listas-personalizadas");
    if (!container) return;

    const listasUnicas = obterTodasAsListas();
    container.innerHTML = "";
    listasUnicas.forEach(nomeLista => {
        const btn = document.createElement("button");
        btn.className = "sidebar-tag";
        if (filtroListaAtiva === nomeLista) btn.classList.add('active');
        
        btn.innerHTML = `${nomeLista} <span class="btn-excluir-lista" onclick="excluirLista('${nomeLista}', event)" title="Excluir Lista"><i class="ph ph-x"></i></span>`;
        btn.onclick = (e) => window.filtrarPorLista(nomeLista, e.currentTarget);
        container.appendChild(btn);
    });
}

window.excluirLista = async function(nomeLista, event) {
    event.stopPropagation(); 
    if (!confirm(`Tem certeza que deseja excluir a lista "${nomeLista}"?\nAs obras não serão apagadas, apenas removidas desta lista.`)) return;

    try {
        const obrasAfetadas = acervo.filter(o => {
            const listas = Array.isArray(o.listasPersonalizadas) ? o.listasPersonalizadas : [o.listaPersonalizada || "Geral"];
            return listas.includes(nomeLista);
        });

        for (const obra of obrasAfetadas) {
            const docRef = doc(db, "mangas", obra.idFirebase);
            if (obra.titulo === "_LIST_MARKER_") {
                await deleteDoc(docRef); 
            } else {
                let novasListas = (Array.isArray(obra.listasPersonalizadas) ? obra.listasPersonalizadas : [obra.listaPersonalizada]).filter(l => l !== nomeLista);
                if (novasListas.length === 0) novasListas = ["Geral"]; 
                
                await updateDoc(docRef, { 
                    listasPersonalizadas: novasListas,
                    listaPersonalizada: novasListas[0]
                });
            }
        }
        if (filtroListaAtiva === nomeLista) window.filtrarPorLista("Geral");
    } catch (err) {
        console.error("Erro ao deletar lista:", err);
        alert("Erro ao excluir a lista.");
    }
};

window.filtrarPorLista = (nome, botaoClicado) => {
    document.querySelectorAll('.sidebar-btn, .sidebar-tag').forEach(b => b.classList.remove('active'));
    if (botaoClicado) botaoClicado.classList.add('active');
    filtroListaAtiva = nome;
    filtroTipo = "Todos"; 
    window.aplicarFiltros();
};

window.filtrarPorTipo = (t, botaoClicado) => {
    document.querySelectorAll('.sidebar-btn, .sidebar-tag').forEach(b => b.classList.remove('active'));
    if (botaoClicado) botaoClicado.classList.add('active');
    filtroTipo = t;
    filtroListaAtiva = "Todas"; 
    window.aplicarFiltros();
};

window.toggleAdulto = function() {
    mostrarAdulto = !mostrarAdulto;
    const btn = document.getElementById("btn-toggle-18");
    const textoBtn = document.getElementById("texto-btn-18");
    const icone = btn.querySelector('i');
    
    if (mostrarAdulto) {
        icone.className = "ph ph-eye";
        textoBtn.innerText = "Ocultar +18";
        btn.style.background = '#ef4444';
        btn.style.color = '#fff';
        window.mostrarToast('Modo +18 Ativado', 'info');
    } else {
        icone.className = "ph ph-eye-slash";
        textoBtn.innerText = "Mostrar +18";
        btn.style.background = '#1f2937';
        btn.style.color = '#ef4444';
        window.mostrarToast('Modo +18 Desativado', 'info');
    }
    
    window.aplicarFiltros(); 
};

window.aplicarFiltros = () => {
    let listaFiltrada = acervo.filter(o => o.titulo !== "_LIST_MARKER_");

    if (!mostrarAdulto) listaFiltrada = listaFiltrada.filter(o => o.adulto !== true);
    
    atualizarBotoesListas();

    if (filtroTexto) {
        listaFiltrada = listaFiltrada.filter(o => 
            (o.titulo || "").toLowerCase().includes(filtroTexto) || 
            (o.titulosAlternativos || "").toLowerCase().includes(filtroTexto)
        );
    }

    if (filtroTipo !== "Todos") {
        listaFiltrada = listaFiltrada.filter(o => o.tipo === filtroTipo);
    }

    if (filtroListaAtiva !== "Todas") {
        listaFiltrada = listaFiltrada.filter(o => {
            const listasDoManga = Array.isArray(o.listasPersonalizadas) ? o.listasPersonalizadas : [o.listaPersonalizada || "Geral"];
            return listasDoManga.includes(filtroListaAtiva);
        });
    }

    const statusSelect = document.getElementById("select-status");
    if (statusSelect && statusSelect.value !== "Todos") {
        listaFiltrada = listaFiltrada.filter(o => o.status === statusSelect.value);
    }

    const meuStatusSelect = document.getElementById("select-meu-status");
    if (meuStatusSelect && meuStatusSelect.value !== "Todos") {
        listaFiltrada = listaFiltrada.filter(o => (o.meuStatus || "Lendo") === meuStatusSelect.value);
    }

    const ordemSelect = document.getElementById("select-ordem");
    if (ordemSelect) {
        const ordem = ordemSelect.value;
        listaFiltrada.sort((a, b) => {
            if (ordem === "az") return (a.titulo || "").localeCompare(b.titulo || "");
            if (ordem === "za") return (b.titulo || "").localeCompare(a.titulo || "");
            if (ordem === "nota-alta") return (b.nota || 0) - (a.nota || 0);
            if (ordem === "nota-baixa") return (a.nota || 0) - (b.nota || 0);
            if (ordem === "cap-alto") return (parseInt(b.capitulo) || 0) - (parseInt(a.capitulo) || 0);
            return 0;
        });
    }

    listaAtualFiltrada = listaFiltrada;
    itensCarregados = 0;
    if(conteinerMangas) conteinerMangas.innerHTML = ""; 
    
    const contador = document.getElementById("contador-total");
    if(contador) contador.innerHTML = `<i class="ph ph-books"></i> ${listaAtualFiltrada.length} obras visíveis`;
    
    carregarMaisItens();
};

function carregarMaisItens() {
    const proximosItens = listaAtualFiltrada.slice(itensCarregados, itensCarregados + itensPorPagina);
    if (proximosItens.length === 0) return; 

    proximosItens.forEach(obra => {
        let classeTipo = (obra.tipo === 'Manhwa') ? 'tipo-manhwa' : (obra.tipo === 'Mangá' ? 'tipo-manga' : 'tipo-novel');
        let tagAdulto = obra.adulto ? `<div style="position: absolute; top: 10px; left: 10px; background: #ef4444; color: white; padding: 4px 8px; border-radius: 4px; font-size: 0.7rem; font-weight: bold; z-index: 2;"><i class="ph-fill ph-warning"></i> +18</div>` : '';

        // Cores do "Meu Status"
        let statusPessoal = obra.meuStatus || "Lendo";
        let corMeuStatus = "#3b82f6"; 
        let iconeMeuStatus = "ph-book-open";
        if (statusPessoal === "Finalizado") { corMeuStatus = "#10b981"; iconeMeuStatus = "ph-check-circle"; } 
        if (statusPessoal === "Pausado") { corMeuStatus = "#f59e0b"; iconeMeuStatus = "ph-pause-circle"; } 
        if (statusPessoal === "Abandonado") { corMeuStatus = "#ef4444"; iconeMeuStatus = "ph-x-circle"; } 
        if (statusPessoal === "Relendo") { corMeuStatus = "#8b5cf6"; iconeMeuStatus = "ph-arrows-clockwise"; } 
        
        // Cores do "Status Lançamento"
        let statusLancamento = obra.status || "Em Andamento";
        let corLancamento = "#3b82f6"; 
        if (statusLancamento === "Finalizado") corLancamento = "#10b981";
        if (statusLancamento === "Hiato") corLancamento = "#f59e0b";

        conteinerMangas.innerHTML += `
            <div class="cartao-poster" onclick="abrirModal('${obra.idFirebase}')" style="position: relative;">
                ${tagAdulto}
                <img src="${obra.capa}" onerror="this.src='https://via.placeholder.com/200x300/1a1a1a/60a5fa?text=Sem+Capa'" loading="lazy" alt="${obra.titulo}" class="capa-bg">
                <div class="card-flutuante">
                    <h4 class="titulo-flutuante">${obra.titulo}</h4>
                    <div class="info-flutuante">
                        
                        <div style="display: flex; justify-content: space-between; align-items: center;">
                            <span id="cap-rapido-${obra.idFirebase}" style="display: flex; align-items: center; gap: 6px;">
                                <i class="ph-fill ph-bookmark-simple" style="color: #3b82f6;"></i> Cap: ${obra.capitulo}
                            </span>
                            <div style="display: flex; gap: 4px;">
                                <button class="btn-mini-cap" onclick="alterarCapituloRapido('${obra.idFirebase}', -1, event)"><i class="ph ph-minus"></i></button>
                                <button class="btn-mini-cap" onclick="alterarCapituloRapido('${obra.idFirebase}', 1, event)"><i class="ph ph-plus"></i></button>
                            </div>
                        </div>

                        <span><i class="ph-fill ph-star" style="color: #f59e0b;"></i> Nota: ${(obra.nota || 5).toFixed(1)}</span>
                        
                        <span id="status-leitura-rapido-${obra.idFirebase}"><i class="ph-fill ${iconeMeuStatus}" style="color: ${corMeuStatus};"></i> Leitura: ${statusPessoal}</span>
                        <span id="status-lancamento-rapido-${obra.idFirebase}"><i class="ph-fill ph-tag" style="color: ${corLancamento};"></i> Lanc: ${statusLancamento}</span>
                        
                        <span class="${classeTipo}" style="margin-top: 5px; display: inline-block; padding: 4px 8px; border-radius: 4px; font-size: 0.8rem; text-align: center;">${obra.tipo}</span>
                    </div>
                </div>
            </div>
        `;
    });
    itensCarregados += proximosItens.length;
}


// ============================================================================
// 6. MODAIS, EDIÇÃO E FORMULÁRIOS
// ============================================================================
window.abrirModalForm = () => {
    renderizarTagsSelecao(["Geral"]);
    const modalForm = document.getElementById('modal-form-fundo');
    const form = document.getElementById('form-nova-obra');
    
    if (form) form.reset(); 
    document.getElementById('input-id-firebase').value = ""; 
    document.getElementById('titulo-form').innerText = "Nova Obra"; 
    
    const containerLinks = document.getElementById("container-links-inputs");
    if (containerLinks) {
        containerLinks.innerHTML = ""; 
        window.adicionarCampoLink();   
    }
    
    const divResultadosApi = document.getElementById("resultado-busca-api");
    if (divResultadosApi) divResultadosApi.style.display = "none";
    
    // Mostra/Esconde a caixa do Relendo ao resetar
    if (document.getElementById("input-cap-anterior")) {
        document.getElementById("caixa-cap-anterior").style.display = "none";
    }

    if (modalForm) modalForm.style.display = 'flex'; 
};

window.abrirModal = function(id) {
    const obra = acervo.find(i => i.idFirebase === id);
    if (!obra) return;

    idAbertoNoModal = id;
    document.getElementById("modal-capa").src = obra.capa || "";
    document.getElementById("modal-titulo").innerText = obra.titulo || "Sem Título";
    
    // --- LÓGICA: Tags de Meu Status Interativas ---
    const meuStatusContainer = document.getElementById("modal-meu-status-tags");
    if (meuStatusContainer) {
        meuStatusContainer.innerHTML = "";
        const opcoesStatus = [
            { nome: "Lendo", cor: "#3b82f6" },
            { nome: "Relendo", cor: "#8b5cf6" }, 
            { nome: "Pausado", cor: "#f59e0b" },
            { nome: "Finalizado", cor: "#10b981" },
            { nome: "Abandonado", cor: "#ef4444" }
        ];
        
        let statusPessoal = obra.meuStatus || "Lendo";

        opcoesStatus.forEach(opt => {
            const tag = document.createElement("span");
            tag.innerText = opt.nome;
            const isSelecionada = (statusPessoal === opt.nome);

            tag.style.cssText = `
                padding: 4px 10px; border-radius: 20px; border: 1px solid ${isSelecionada ? opt.cor + '80' : '#333'};
                cursor: pointer; font-size: 0.75rem; transition: 0.2s; display: inline-block; margin: 2px;
                background: ${isSelecionada ? opt.cor + '20' : '#1a1a1a'};
                color: ${isSelecionada ? opt.cor : '#888'};
                font-weight: ${isSelecionada ? 'bold' : 'normal'};
            `;

            tag.onclick = async (e) => {
                e.stopPropagation(); 
                if (statusPessoal === opt.nome) return; 
                
                pausarRedraw = true; 
                try {
                    await updateDoc(doc(db, "mangas", id), { meuStatus: opt.nome });
                    obra.meuStatus = opt.nome; 
                    
                    const spanHover = document.getElementById(`status-leitura-rapido-${id}`);
                    let iconeNovo = "ph-book-open";
                    if (opt.nome === "Finalizado") iconeNovo = "ph-check-circle";
                    if (opt.nome === "Relendo") iconeNovo = "ph-arrows-clockwise";
                    if (opt.nome === "Pausado") iconeNovo = "ph-pause-circle";
                    if (opt.nome === "Abandonado") iconeNovo = "ph-x-circle";

                    if (spanHover) {
                        spanHover.innerHTML = `<i class="ph-fill ${iconeNovo}" style="color: ${opt.cor};"></i> Leitura: ${opt.nome}`;
                    }
                    window.abrirModal(id); 
                } catch(err) { console.error("Erro ao alterar meu status", err); }
            };
            meuStatusContainer.appendChild(tag);
        });
    }

    // --- LÓGICA: Tags de Status Lançamento Interativas ---
    const statusContainer = document.getElementById("modal-status-tags");
    if (statusContainer) {
        statusContainer.innerHTML = "";
        const opcoesLancamento = [
            { nome: "Em Andamento", cor: "#3b82f6" },
            { nome: "Finalizado", cor: "#10b981" },
            { nome: "Hiato", cor: "#f59e0b" }
        ];
        
        let statusObra = obra.status || "Em Andamento";

        opcoesLancamento.forEach(opt => {
            const tag = document.createElement("span");
            tag.innerText = opt.nome;
            const isSelecionada = (statusObra === opt.nome);

            tag.style.cssText = `
                padding: 4px 10px; border-radius: 20px; border: 1px solid ${isSelecionada ? opt.cor + '80' : '#333'};
                cursor: pointer; font-size: 0.75rem; transition: 0.2s; display: inline-block; margin: 2px;
                background: ${isSelecionada ? opt.cor + '20' : '#1a1a1a'};
                color: ${isSelecionada ? opt.cor : '#888'};
                font-weight: ${isSelecionada ? 'bold' : 'normal'};
            `;

            tag.onclick = async (e) => {
                e.stopPropagation(); 
                if (statusObra === opt.nome) return; 
                
                pausarRedraw = true;
                try {
                    await updateDoc(doc(db, "mangas", id), { status: opt.nome });
                    obra.status = opt.nome; 
                    
                    const spanHoverLanc = document.getElementById(`status-lancamento-rapido-${id}`);
                    if (spanHoverLanc) {
                        spanHoverLanc.innerHTML = `<i class="ph-fill ph-tag" style="color: ${opt.cor};"></i> Lanc: ${opt.nome}`;
                    }
                    window.abrirModal(id);
                } catch(err) { console.error("Erro ao alterar status de lançamento", err); }
            };
            statusContainer.appendChild(tag);
        });
    }

    // --- LÓGICA: Tags de Listas Interativas ---
    const listasContainer = document.getElementById("modal-listas-tags");
    if (listasContainer) {
        let selecionadas = Array.isArray(obra.listasPersonalizadas) ? [...obra.listasPersonalizadas] : (obra.listaPersonalizada ? [obra.listaPersonalizada] : ["Geral"]);
        if (selecionadas.length === 0) selecionadas = ["Geral"];

        const listasUnicas = obterTodasAsListas();
        if (!listasUnicas.includes("Geral")) listasUnicas.unshift("Geral");

        listasContainer.innerHTML = "";

        listasUnicas.forEach(nome => {
            const tag = document.createElement("span");
            tag.innerText = nome;
            const isSelecionada = selecionadas.includes(nome);

            tag.style.cssText = `
                padding: 4px 10px; border-radius: 20px; border: 1px solid ${isSelecionada ? '#3b82f6' : '#333'};
                cursor: pointer; font-size: 0.75rem; transition: 0.2s; display: inline-block; margin: 2px;
                background: ${isSelecionada ? '#3b82f620' : '#1a1a1a'};
                color: ${isSelecionada ? '#3b82f6' : '#888'};
                font-weight: ${isSelecionada ? 'bold' : 'normal'};
            `;

            tag.onclick = async (e) => {
                e.stopPropagation(); 
                
                let novasSelecionadas = [...selecionadas];
                if (nome === "Geral") {
                    novasSelecionadas = ["Geral"];
                } else {
                    novasSelecionadas = novasSelecionadas.filter(l => l !== "Geral");
                    if (novasSelecionadas.includes(nome)) {
                        novasSelecionadas = novasSelecionadas.filter(l => l !== nome);
                    } else {
                        novasSelecionadas.push(nome);
                    }
                    if (novasSelecionadas.length === 0) novasSelecionadas = ["Geral"];
                }

                pausarRedraw = true; 
                try {
                    await updateDoc(doc(db, "mangas", id), {
                        listasPersonalizadas: novasSelecionadas,
                        listaPersonalizada: novasSelecionadas[0]
                    });
                    obra.listasPersonalizadas = novasSelecionadas;
                    obra.listaPersonalizada = novasSelecionadas[0];
                    window.abrirModal(id); 
                } catch(err) { console.error("Erro ao alterar lista", err); }
            };
            listasContainer.appendChild(tag);
        });
    }

    // --- Tratamento dos Textos, Capítulos e Releitura ---
    document.getElementById("modal-capitulo-editavel").value = obra.capitulo || "0";
    
    const inputAnterior = document.getElementById("modal-cap-anterior-editavel");
    const containerReleitura = document.getElementById("container-releitura");
    if (inputAnterior && containerReleitura) {
        inputAnterior.value = obra.capituloAnterior || "0";
        containerReleitura.style.display = (obra.meuStatus === "Relendo") ? "flex" : "none";
    }

    const generosContainer = document.getElementById("modal-generos-texto");
    if (generosContainer) {
        generosContainer.innerHTML = "";
        if (obra.generos) {
            const listaGeneros = obra.generos.split(',').map(g => g.trim()).filter(g => g);
            listaGeneros.forEach(gen => { generosContainer.innerHTML += `<span class="tag-genero">${gen}</span>`; });
        } else {
            generosContainer.innerHTML = `<span style="color: #666; font-size: 0.85rem;">Nenhum gênero cadastrado</span>`;
        }
    }
    
    const altContainer = document.getElementById("modal-titulos-alt");
    if (altContainer) {
        altContainer.innerHTML = "";
        if (obra.titulosAlternativos) {
            const listaAlt = obra.titulosAlternativos.split(',').map(t => t.trim()).filter(t => t);
            listaAlt.forEach(alt => { altContainer.innerHTML += `<span class="tag-alt">${alt}</span>`; });
        } else {
            altContainer.innerHTML = `<span style="color: #555; font-size: 0.8rem; font-style: italic;">Nenhum nome alternativo</span>`;
        }
    }
    
    document.getElementById("modal-texto-sinopse").innerText = obra.sinopse || "Nenhuma sinopse disponível.";
    if(document.getElementById("modal-diario-editavel")) document.getElementById("modal-diario-editavel").value = obra.diario || "";

    const containerLinks = document.getElementById("container-links-leitura");
    containerLinks.innerHTML = "";
    if (obra.linksLeitura && Array.isArray(obra.linksLeitura)) {
        obra.linksLeitura.forEach(linha => {
            if (typeof linha === 'string') {
                let url = linha.trim(), nomeBotao = "Ler";
                if (linha.includes('|')) {
                    const partes = linha.split('|');
                    nomeBotao = partes[0].trim(); url = partes[1].trim();
                } else {
                    try { nomeBotao = new URL(url).hostname.replace('www.', ''); } catch(e) {}
                }
                if(url && !url.startsWith('http')) url = 'https://' + url;
                containerLinks.innerHTML += `<a class="btn-ler-obra" href="${url}" target="_blank"><i class="ph ph-book-open"></i> ${nomeBotao}</a>`;
            }
        });
    }
    
    modalFundo.style.display = "flex";
}

window.prepararEdicao = function() {
    const o = acervo.find(i => i.idFirebase === idAbertoNoModal);
    if (!o) return;
    
    const listasDoManga = o.listasPersonalizadas || (o.listaPersonalizada ? [o.listaPersonalizada] : ["Geral"]);
    renderizarTagsSelecao(listasDoManga);
    
    document.getElementById("input-titulo").value = o.titulo || "";
    document.getElementById("input-titulos-alt").value = o.titulosAlternativos || "";
    document.getElementById("input-generos").value = o.generos || "";
    document.getElementById("input-tipo").value = o.tipo || "Mangá";
    document.getElementById("input-capitulo").value = o.capitulo || 0;
    document.getElementById("input-id-firebase").value = o.idFirebase;
    
    if (document.getElementById("input-meu-status")) {
        document.getElementById("input-meu-status").value = o.meuStatus || "Lendo";
    }
    if (document.getElementById("input-cap-anterior")) {
        document.getElementById("input-cap-anterior").value = o.capituloAnterior || "0";
        document.getElementById("caixa-cap-anterior").style.display = (o.meuStatus === "Relendo") ? "flex" : "none";
    }
    
    document.getElementById("input-status").value = o.status || "Em Andamento";
    document.getElementById("input-nota").value = o.nota || 5;
    document.getElementById("input-capa").value = o.capa || "";
    document.getElementById("input-sinopse").value = o.sinopse || "";
    if(document.getElementById("input-diario")) document.getElementById("input-diario").value = o.diario || "";
    
    if (document.getElementById("input-adulto")) {
        document.getElementById("input-adulto").checked = o.adulto === true;
    }
    
    const containerLinks = document.getElementById("container-links-inputs");
    containerLinks.innerHTML = "";
    if (o.linksLeitura && Array.isArray(o.linksLeitura) && o.linksLeitura.length > 0) {
        o.linksLeitura.forEach(linha => {
            if (typeof linha === 'string') {
                let nome = "", url = linha;
                if (linha.includes('|')) {
                    const partes = linha.split('|');
                    nome = partes[0].trim(); url = partes[1].trim();
                }
                window.adicionarCampoLink(nome, url);
            }
        });
    } else { 
        window.adicionarCampoLink(); 
    }
    
    fecharModal(); 
    document.getElementById('titulo-form').innerText = "Editar Obra"; 
    modalFormFundo.style.display = "flex"; 
}

window.prepararAdicao = function() {
    formulario.reset();
    document.getElementById("input-id-firebase").value = "";
    document.getElementById("resultado-busca-api").style.display = "none";
    document.getElementById("container-links-inputs").innerHTML = "";
    if (document.getElementById("input-meu-status")) document.getElementById("input-meu-status").value = "Lendo";
    window.adicionarCampoLink();
    modalFormFundo.style.display = "flex";
}

window.adicionarCampoLink = function(nome = "", url = "") {
    const container = document.getElementById("container-links-inputs");
    if(!container) return; 
    const div = document.createElement("div");
    div.className = "link-row";
    div.innerHTML = `
        <input type="text" class="link-name-input" placeholder="Site (Ex: Scan)" value="${nome}">
        <input type="url" class="link-url-input" placeholder="https://..." value="${url}">
        <button type="button" class="btn-remover-link" onclick="this.parentElement.remove()" title="Remover link"><i class="ph ph-x"></i></button>
    `;
    container.appendChild(div);
}

window.alterarCapitulo = async function(val) {
    let input = document.getElementById("modal-capitulo-editavel");
    let novo = (parseInt(input.value) || 0) + val;
    if(novo < 0) novo = 0;
    await updateDoc(doc(db, "mangas", idAbertoNoModal), { capitulo: novo.toString() });
}

window.atualizarCapituloDigitado = async function() {
    let input = document.getElementById("modal-capitulo-editavel");
    let novo = parseInt(input.value) || 0;
    if(novo < 0) novo = 0;
    await updateDoc(doc(db, "mangas", idAbertoNoModal), { capitulo: novo.toString() });
}

window.atualizarCapituloAnterior = async function() {
    let input = document.getElementById("modal-cap-anterior-editavel");
    let novo = parseInt(input.value) || 0;
    if(novo < 0) novo = 0;
    await updateDoc(doc(db, "mangas", idAbertoNoModal), { capituloAnterior: novo.toString() });
    window.mostrarToast("Capítulo anterior salvo!", "success");
}

window.excluirObra = async function() {
    if(confirm("Excluir definitivamente?")) {
        await deleteDoc(doc(db, "mangas", idAbertoNoModal));
        fecharModal();
    }
}

// Fechamento de Modais
window.fecharModal = () => { modalFundo.style.display = "none"; idAbertoNoModal = ""; };
window.fecharModalForm = () => { 
    modalFormFundo.style.display = "none"; 
    const inputBuscaApi = document.getElementById("input-busca-api");
    if (inputBuscaApi) inputBuscaApi.value = "";
    
    const divResultadosApi = document.getElementById("resultado-busca-api");
    if (divResultadosApi) {
        divResultadosApi.style.display = "none";
        divResultadosApi.innerHTML = "";
    }
    resultadosAPI = [];
};
window.fecharModalPeloFundo = (e) => { if (e.target === modalFundo) window.fecharModal(); };
window.fecharModalFormPeloFundo = (e) => { if (e.target === modalFormFundo) window.fecharModalForm(); };


// ============================================================================
// 7. INTEGRAÇÃO COM APIs (BUSCA EXTERNA)
// ============================================================================
window.buscarNaAPI = async function() {
    const q = document.getElementById("input-busca-api").value.trim();
    if(!q) return;

    const div = document.getElementById("resultado-busca-api");
    const btn = document.getElementById("btn-buscar-api");
    
    btn.innerHTML = '<i class="ph ph-spinner-gap ph-spin"></i>';
    btn.disabled = true;
    div.innerHTML = "<p style='padding:15px; color:#aaa; text-align:center;'>Consultando 4 bases de dados...</p>";
    div.style.display = "block";
    
    const mdFetchBlindado = async (url) => {
        try {
            const res = await fetch(`https://api.allorigins.win/get?url=${encodeURIComponent(url)}`);
            if (res.ok) {
                const data = await res.json();
                if (data.contents) return JSON.parse(data.contents);
            }
        } catch(e) {}
        try {
            const res = await fetch(`https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(url)}`);
            if (res.ok) return await res.json();
        } catch(e) {}
        throw new Error("MangaDex bloqueado.");
    };

    const aniFetchBlindado = async (query, variables) => {
        try {
            const res = await fetch('https://graphql.anilist.co', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                body: JSON.stringify({ query, variables })
            });
            if (res.ok) return await res.json();
        } catch(e) {}
        try {
            const urlGET = `https://graphql.anilist.co?query=${encodeURIComponent(query)}&variables=${encodeURIComponent(JSON.stringify(variables))}`;
            const res = await fetch(`https://api.allorigins.win/get?url=${encodeURIComponent(urlGET)}`);
            if (res.ok) {
                const data = await res.json();
                if (data.contents) return JSON.parse(data.contents);
            }
        } catch(e) {}
        try {
            const res = await fetch('https://corsproxy.io/?https://graphql.anilist.co', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                body: JSON.stringify({ query, variables })
            });
            if (res.ok) return await res.json();
        } catch(e) {}
        throw new Error("AniList bloqueado.");
    };

    try {
        resultadosAPI = []; 

        // 1. KITSU
        const kitsuPromise = fetch(`https://kitsu.io/api/edge/manga?filter[text]=${encodeURIComponent(q)}&page[limit]=5`)
            .then(res => res.ok ? res.json() : Promise.reject())
            .then(d => {
                return (d.data || []).map(m => {
                    const t = m.attributes?.canonicalTitle || "Sem Título";
                    let altArr = [];
                    if(m.attributes?.titles) Object.values(m.attributes.titles).forEach(val => { if(val && val !== t) altArr.push(val); });
                    let st = m.attributes?.status === "finished" ? "Finalizado" : (m.attributes?.status !== "current" ? "Hiato" : "Em Andamento");
                    let tipo = m.attributes?.mangaType === "manhwa" ? "Manhwa" : (m.attributes?.mangaType === "novel" ? "Novel" : "Mangá");

                    return {
                        fonteNome: "Kitsu", ano: m.attributes?.startDate ? m.attributes.startDate.substring(0,4) : "N/A",
                        t: t, alts: altArr.join(", "), capa: m.attributes?.posterImage?.original || "",
                        sin: m.attributes?.synopsis || "", gen: "", cap: m.attributes?.chapterCount || 0,
                        nota: m.attributes?.averageRating ? (m.attributes.averageRating / 20).toFixed(1) : 5,
                        st: st, tipo: tipo
                    };
                });
            }).catch(() => []);

        // 2. MANGADEX
        const urlMD = `https://api.mangadex.org/manga?title=${encodeURIComponent(q)}&limit=5&includes[]=cover_art`;
        const mangadexPromise = mdFetchBlindado(urlMD)
            .then(d => {
                if (!d || !d.data) return [];
                return d.data.map(m => {
                    const titles = m.attributes?.title || {};
                    const t = titles.en || titles['pt-br'] || titles['ja-ro'] || Object.values(titles)[0] || "Sem Título";
                    let altArr = [];
                    (m.attributes?.altTitles || []).forEach(at => { let val = Object.values(at)[0]; if(val) altArr.push(val); });
                    const art = (m.relationships || []).find(rel => rel.type === 'cover_art');
                    const capa = (art && art.attributes?.fileName) ? `https://uploads.mangadex.org/covers/${m.id}/${art.attributes.fileName}` : "";
                    const descriptions = m.attributes?.description || {};
                    let st = m.attributes?.status === "completed" ? "Finalizado" : ((m.attributes?.status === "hiatus" || m.attributes?.status === "cancelled") ? "Hiato" : "Em Andamento");

                    return {
                        fonteNome: "MangaDex", ano: m.attributes?.year || "N/A",
                        t: t, alts: altArr.join(", "), capa: capa,
                        sin: descriptions['pt-br'] || descriptions.en || Object.values(descriptions)[0] || "",
                        gen: (m.attributes?.tags || []).filter(tg => tg.attributes?.group === 'genre').map(tg => tg.attributes?.name?.en).filter(Boolean).join(", "),
                        cap: m.attributes?.lastChapter || 0, nota: 5, st: st, tipo: "Mangá"
                    };
                });
            }).catch(() => []);
            
        // 3. JIKAN (MyAnimeList)
        const jikanPromise = fetch(`https://api.jikan.moe/v4/manga?q=${encodeURIComponent(q)}&limit=5`)
            .then(res => res.ok ? res.json() : Promise.reject())
            .catch(() => {
                return fetch(`https://api.allorigins.win/get?url=${encodeURIComponent(`https://api.jikan.moe/v4/manga?q=${encodeURIComponent(q)}&limit=5`)}`)
                    .then(res => res.json())
                    .then(json => JSON.parse(json.contents))
                    .catch(() => ({ data: [] }));
            })
            .then(d => {
                if (!d || !d.data) return [];
                return d.data.map(m => {
                    const t = m.title || "Sem Título";
                    let altArr = [];
                    if(m.title_english && m.title_english !== t) altArr.push(m.title_english);
                    if(m.title_japanese && m.title_japanese !== t) altArr.push(m.title_japanese);
                    if(m.title_synonyms) altArr = altArr.concat(m.title_synonyms);
                    let st = m.status === "Finished" ? "Finalizado" : ((m.status === "On Hiatus" || m.status === "Discontinued") ? "Hiato" : "Em Andamento");

                    return {
                        fonteNome: "MyAnimeList", ano: m.published?.prop?.from?.year || "N/A",
                        t: t, alts: altArr.join(", "), capa: m.images?.jpg?.large_image_url || m.images?.jpg?.image_url || "",
                        sin: (m.synopsis || "").replace("[Written by MAL Rewrite]", "").trim(),
                        gen: (m.genres || []).map(g => g.name).join(", "), cap: m.chapters || 0,
                        nota: m.score ? (m.score / 2).toFixed(1) : 5, st: st, tipo: "Mangá"
                    };
                });
            }).catch(() => []);

        // 4. ANILIST
        const queryAniList = `
        query ($search: String) {
          Page(page: 1, perPage: 5) {
            media(search: $search, type: MANGA) {
              title { romaji english native }
              synonyms startDate { year }
              coverImage { extraLarge }
              description(asHtml: false)
              genres chapters averageScore status countryOfOrigin format
            }
          }
        }`;

        const anilistPromise = aniFetchBlindado(queryAniList, { search: q })
        .then(d => {
            if(!d || !d.data || !d.data.Page || !d.data.Page.media) return [];
            return d.data.Page.media.map(m => {
                const t = m.title?.romaji || m.title?.english || m.title?.native || "Sem Título";
                let altArr = [];
                if (m.title?.english && m.title.english !== t) altArr.push(m.title.english);
                if (m.title?.native && m.title.native !== t) altArr.push(m.title.native);
                if (m.synonyms) altArr = altArr.concat(m.synonyms);
                
                let st = m.status === "FINISHED" ? "Finalizado" : ((m.status === "HIATUS" || m.status === "CANCELLED") ? "Hiato" : "Em Andamento");
                let tipo = m.format === "NOVEL" ? "Novel" : (m.countryOfOrigin === "KR" ? "Manhwa" : (m.countryOfOrigin === "CN" ? "Manhua" : "Mangá"));
                let sinopseLimpa = (m.description || "").replace(/<[^>]*>?/gm, '').trim();

                return {
                    fonteNome: "AniList", ano: m.startDate?.year || "N/A",
                    t: t, alts: altArr.join(", "), capa: m.coverImage?.extraLarge || "",
                    sin: sinopseLimpa, gen: (m.genres || []).join(", "), cap: m.chapters || 0,
                    nota: m.averageScore ? (m.averageScore / 20).toFixed(1) : 5, st: st, tipo: tipo
                };
            });
        }).catch(() => []);

        const respostas = await Promise.allSettled([kitsuPromise, mangadexPromise, jikanPromise, anilistPromise]);
        
        respostas.forEach(resposta => {
            if (resposta.status === "fulfilled" && resposta.value.length > 0) {
                resultadosAPI = resultadosAPI.concat(resposta.value);
            }
        });

        div.innerHTML = `
            <div style="display: flex; justify-content: space-between; align-items: center; padding: 10px; background: #2a2a2a; border-radius: 8px 8px 0 0;">
                <span style="color: #ddd; font-size: 0.85rem; font-weight: bold;">Resultados (${resultadosAPI.length})</span>
                <button type="button" onclick="document.getElementById('resultado-busca-api').style.display='none'" style="background: transparent; color: #ef4444; border: none; cursor: pointer; display: flex; align-items: center; gap: 4px; font-weight: bold;"><i class="ph ph-x"></i> Fechar</button>
            </div>
        `;

        if(resultadosAPI.length === 0) {
            div.innerHTML += "<p style='padding:15px;color:#94a3b8;'>Nenhum resultado encontrado. As APIs externas podem estar instáveis.</p>";
        } else {
            resultadosAPI.forEach((obra, i) => {
                let corFonte = "#3b82f6"; 
                if (obra.fonteNome === "MangaDex") corFonte = "#f97316"; 
                if (obra.fonteNome === "Kitsu") corFonte = "#ec4899"; 
                if (obra.fonteNome === "AniList") corFonte = "#0284c7"; 

                div.innerHTML += `
                    <div class="item-api" style="position: relative; display: flex; flex-direction: column; padding: 12px; border-bottom: 1px solid #333; gap: 10px;">
                        <div style="display: flex; gap: 12px; align-items: flex-start;">
                            <img src="${obra.capa}" onerror="this.src='https://via.placeholder.com/50x75/1a1a1a/60a5fa?text=Sem+Capa'" style="width: 55px; height: 80px; object-fit: cover; border-radius: 4px;">
                            <div style="width: 100%;">
                                <h4 style="margin-bottom: 4px; padding-right: 70px; font-size: 1rem; color: #fff;">${obra.t}</h4>
                                <p style="font-size: 0.75rem; color: #888;">Ano: ${obra.ano}</p>
                                <span style="position: absolute; top: 12px; right: 12px; background: ${corFonte}; color: white; padding: 2px 6px; border-radius: 4px; font-size: 0.65rem; font-weight: bold;">
                                    ${obra.fonteNome}
                                </span>
                            </div>
                        </div>

                        <div style="display: flex; gap: 8px; margin-top: 5px;">
                            <button type="button" onclick="preencherComAPI(${i}, 'tudo')" style="flex: 1; background: #3b82f6; color: white; border: none; padding: 6px; border-radius: 4px; font-size: 0.75rem; cursor: pointer; transition: 0.2s; font-weight: bold;"><i class="ph ph-check-square"></i> Tudo</button>
                            <button type="button" onclick="preencherComAPI(${i}, 'info')" style="flex: 1; background: #475569; color: white; border: none; padding: 6px; border-radius: 4px; font-size: 0.75rem; cursor: pointer; transition: 0.2s; font-weight: bold;"><i class="ph ph-text-aa"></i> Textos</button>
                            <button type="button" onclick="preencherComAPI(${i}, 'capa')" style="flex: 1; background: #10b981; color: white; border: none; padding: 6px; border-radius: 4px; font-size: 0.75rem; cursor: pointer; transition: 0.2s; font-weight: bold;"><i class="ph ph-image"></i> Capa</button>
                        </div>
                    </div>`;
            });
        }
    } catch(err) {
        console.error("Erro fatal no motor de busca:", err);
        div.innerHTML = `<p style='padding:15px; color:#ef4444;'>Erro na conexão com as APIs.</p>`;
    } finally {
        btn.innerHTML = '<i class="ph ph-magnifying-glass"></i> Buscar';
        btn.disabled = false;
    }
}

window.preencherComAPI = function(i, modo = 'tudo') {
    const m = resultadosAPI[i];
    if(!m) return;
    
    if (modo === 'tudo' || modo === 'info') {
        document.getElementById("input-titulo").value = m.t || "";
        document.getElementById("input-titulos-alt").value = m.alts || "";
        document.getElementById("input-sinopse").value = m.sin || "";
        if(m.gen) document.getElementById("input-generos").value = m.gen;
        document.getElementById("input-capitulo").value = m.cap || 0;
        document.getElementById("input-nota").value = m.nota || 5;
        document.getElementById("input-status").value = m.st || "Em Andamento";
        document.getElementById("input-tipo").value = m.tipo || "Mangá";
    }
    
    if (modo === 'tudo' || modo === 'capa') {
        document.getElementById("input-capa").value = m.capa || "";
    }
    
    if (modo === 'capa') window.mostrarToast('Capa inserida com sucesso!', 'success');
    else if (modo === 'info') window.mostrarToast('Textos inseridos com sucesso!', 'success');
    else {
        window.mostrarToast('Obra preenchida completamente!', 'success');
        document.getElementById("resultado-busca-api").style.display = "none";
        document.getElementById("input-busca-api").value = "";
    }
}


// ============================================================================
// 8. EXTRAS, BACKUP, PDF E LISTAS
// ============================================================================
window.exportarDados = () => {
    const blob = new Blob([JSON.stringify(acervo.map(({idFirebase, ...r}) => r), null, 2)], {type: "application/json"});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = "backup.json"; a.click();
};

window.importarDados = (e) => {
    const reader = new FileReader();
    reader.onload = async (f) => {
        const lista = JSON.parse(f.target.result);
        for (const o of lista) {
            if(!acervo.some(i => i.titulo === o.titulo)) await addDoc(collection(db, "mangas"), o);
        }
        location.reload();
    };
    reader.readAsText(e.target.files[0]);
};

window.gerarPDF = () => {
    if (!acervo || acervo.length === 0) {
        window.mostrarToast("O seu acervo está vazio! Adicione obras primeiro.", "error");
        return;
    }
    
    // Substitui o alerta feio pelo Toast moderno
    window.mostrarToast("A preparar o seu PDF... Aguarde um momento.", "info");

    const elemento = document.createElement('div');
    elemento.style.padding = '20px 30px';
    elemento.style.fontFamily = "'Inter', Arial, sans-serif";
    elemento.style.background = '#ffffff'; 

    const dataHoje = new Date().toLocaleDateString('pt-BR');
    
    // 1. Cabeçalho Moderno e Limpo
    let html = `
        <div style="border-bottom: 2px solid #3b82f6; padding-bottom: 15px; margin-bottom: 25px; display: flex; justify-content: space-between; align-items: flex-end;">
            <div>
                <h1 style="color: #111827; font-size: 26px; margin: 0 0 5px 0; font-weight: 800;">Meu Acervo</h1>
                <p style="color: #6b7280; font-size: 12px; margin: 0; text-transform: uppercase; letter-spacing: 1px;">Relatório de Leitura</p>
            </div>
            <div style="text-align: right;">
                <p style="color: #111827; font-size: 14px; margin: 0 0 4px 0;"><strong>Total:</strong> ${acervo.length} obras</p>
                <p style="color: #6b7280; font-size: 12px; margin: 0;">Data: ${dataHoje}</p>
            </div>
        </div>
    `;

    // 2. Agrupar as obras pelo "Meu Status" (Lendo, Relendo, etc)
    const statusOrdem = ["Lendo", "Relendo", "Pausado", "Finalizado", "Abandonado"];
    
    statusOrdem.forEach(status => {
        // Filtra as obras deste status e organiza de A a Z
        const obrasDoStatus = acervo.filter(o => (o.meuStatus || "Lendo") === status).sort((a, b) => a.titulo.localeCompare(b.titulo));
        
        if (obrasDoStatus.length > 0) {
            // Define a cor de cada secção para combinar com o seu layout
            let corStatus = "#3b82f6"; // Lendo (Azul)
            if(status === "Finalizado") corStatus = "#10b981"; // Verde
            if(status === "Pausado") corStatus = "#f59e0b"; // Laranja
            if(status === "Abandonado") corStatus = "#ef4444"; // Vermelho
            if(status === "Relendo") corStatus = "#8b5cf6"; // Roxo

            html += `
                <h2 style="font-size: 16px; color: ${corStatus}; border-bottom: 1px solid #e5e7eb; padding-bottom: 5px; margin-top: 25px; margin-bottom: 15px; text-transform: uppercase; page-break-after: avoid;">
                    ${status} (${obrasDoStatus.length})
                </h2>
                <table style="width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 20px;">
                    <thead>
                        <tr style="background-color: #f3f4f6; color: #374151; text-align: left;">
                            <th style="padding: 10px; border-bottom: 1px solid #d1d5db; width: 45%;">Título</th>
                            <th style="padding: 10px; border-bottom: 1px solid #d1d5db; width: 15%;">Tipo</th>
                            <th style="padding: 10px; border-bottom: 1px solid #d1d5db; width: 20%;">Status (Lanç.)</th>
                            <th style="padding: 10px; border-bottom: 1px solid #d1d5db; width: 10%; text-align: center;">Capítulo</th>
                            <th style="padding: 10px; border-bottom: 1px solid #d1d5db; width: 10%; text-align: center;">Nota</th>
                        </tr>
                    </thead>
                    <tbody>
            `;

            obrasDoStatus.forEach(obra => {
                // A tag "page-break-inside: avoid" impede que uma linha fique cortada a meio entre páginas do PDF
                html += `
                    <tr style="page-break-inside: avoid;">
                        <td style="padding: 8px 10px; border-bottom: 1px solid #e5e7eb; color: #111827;"><strong>${obra.titulo}</strong></td>
                        <td style="padding: 8px 10px; border-bottom: 1px solid #e5e7eb; color: #4b5563;">${obra.tipo || '-'}</td>
                        <td style="padding: 8px 10px; border-bottom: 1px solid #e5e7eb; color: #4b5563;">${obra.status || 'Em Andamento'}</td>
                        <td style="padding: 8px 10px; border-bottom: 1px solid #e5e7eb; text-align: center; font-weight: bold; color: #111827;">${obra.capitulo || '0'}</td>
                        <td style="padding: 8px 10px; border-bottom: 1px solid #e5e7eb; text-align: center; color: #f59e0b; font-weight: bold;">★ ${obra.nota || '5'}</td>
                    </tr>
                `;
            });
            
            html += `</tbody></table>`;
        }
    });

    elemento.innerHTML = html;

    const opcoes = {
        margin:       [10, 10, 15, 10], // Margens [Topo, Direita, Baixo, Esquerda]
        filename:     `Meu_Acervo_${dataHoje.replace(/\//g, '-')}.pdf`,
        image:        { type: 'jpeg', quality: 0.98 },
        html2canvas:  { scale: 2, useCORS: true }, 
        jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait' }
    };

    html2pdf().set(opcoes).from(elemento).save().then(() => {
        window.mostrarToast("PDF transferido com sucesso!", "success");
    }).catch(err => {
        console.error(err);
        window.mostrarToast("Erro ao gerar o PDF.", "error");
    });
};

window.criarListaVazia = async function() {
    const input = document.getElementById("input-nova-lista-sidebar");
    const nomeLista = input.value.trim();
    if (!nomeLista) return;
    try {
        await addDoc(collection(db, "mangas"), {
            titulo: "_LIST_MARKER_", 
            listaPersonalizada: nomeLista,
            listasPersonalizadas: [nomeLista],
            tipo: "Sistema"
        });
        input.value = ""; 
    } catch (err) { console.error("Erro ao criar lista:", err); }
};

window.renderizarTagsSelecao = function(valoresAtuais) {
    const container = document.getElementById("container-tags-selecao");
    if (!container) return;

    let selecionadas = Array.isArray(valoresAtuais) ? [...valoresAtuais] : (valoresAtuais ? [valoresAtuais] : ["Geral"]);
    if (selecionadas.length === 0) selecionadas = ["Geral"];

    const listasUnicas = obterTodasAsListas();
    listasUnicas.unshift("Geral");

    container.innerHTML = "";

    listasUnicas.forEach(nome => {
        const tag = document.createElement("span");
        tag.innerText = nome;
        const isSelecionada = selecionadas.includes(nome);

        tag.style.cssText = `
            padding: 6px 12px; border-radius: 20px; border: 1px solid #333;
            cursor: pointer; font-size: 0.85rem; transition: 0.2s;
            background: ${isSelecionada ? '#3b82f6' : '#1a1a1a'};
            color: ${isSelecionada ? '#fff' : '#aaa'};
        `;

        tag.onclick = () => {
            if (nome === "Geral") {
                selecionadas = ["Geral"];
            } else {
                selecionadas = selecionadas.filter(l => l !== "Geral"); 
                if (selecionadas.includes(nome)) selecionadas = selecionadas.filter(l => l !== nome); 
                else selecionadas.push(nome); 
                
                if (selecionadas.length === 0) selecionadas = ["Geral"]; 
            }
            
            document.getElementById("input-lista").value = JSON.stringify(selecionadas);
            renderizarTagsSelecao(selecionadas); 
        };
        container.appendChild(tag);
    });
    document.getElementById("input-lista").value = JSON.stringify(selecionadas);
};


// ============================================================================
// 9. NOTIFICAÇÕES E EVENTOS DE TELA
// ============================================================================
window.mostrarToast = function(mensagem, tipo = 'success') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast ${tipo}`;
    
    let icone = '<i class="ph-fill ph-check-circle" style="color: #10b981; font-size: 1.5rem;"></i>';
    if (tipo === 'error') icone = '<i class="ph-fill ph-warning-circle" style="color: #ef4444; font-size: 1.5rem;"></i>';
    else if (tipo === 'info') icone = '<i class="ph-fill ph-info" style="color: #3b82f6; font-size: 1.5rem;"></i>';

    toast.innerHTML = `${icone} <span>${mensagem}</span>`;
    container.appendChild(toast);

    setTimeout(() => toast.classList.add('show'), 10);
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 400); 
    }, 3000);
};

window.alterarCapituloRapido = async function(id, val, event) {
    event.stopPropagation(); 
    
    const obra = acervo.find(i => i.idFirebase === id);
    if (!obra) return;
    
    let novo = (parseInt(obra.capitulo) || 0) + val;
    if (novo < 0) novo = 0;
    
    const spanCapitulo = document.getElementById(`cap-rapido-${id}`);
    if (spanCapitulo) spanCapitulo.innerHTML = `<i class="ph-fill ph-bookmark-simple" style="color: #3b82f6;"></i> Cap: ${novo}`;
    
    pausarRedraw = true;
    try {
        await updateDoc(doc(db, "mangas", id), { capitulo: novo.toString() });
        window.mostrarToast(`Capítulo atualizado para ${novo}!`, 'success');
    } catch(err) {
        window.mostrarToast('Erro ao atualizar capítulo!', 'error');
        console.error(err);
    }
};

window.limparBusca = () => {
    const inputBusca = document.getElementById('barra-pesquisa');
    if (inputBusca) {
        inputBusca.value = ''; 
        document.getElementById('btn-limpar-busca').style.display = 'none'; 
        inputBusca.dispatchEvent(new Event('input')); 
    }
};

const inputBuscaEvent = document.getElementById('barra-pesquisa');
if (inputBuscaEvent) {
    inputBuscaEvent.addEventListener('input', (e) => {
        const btnLimpar = document.getElementById('btn-limpar-busca');
        if (e.target.value.length > 0) btnLimpar.style.display = 'flex';
        else btnLimpar.style.display = 'none';
        
        filtroTexto = e.target.value.toLowerCase();
        aplicarFiltros();
    });
}

window.voltarAoTopo = () => { window.scrollTo({ top: 0, behavior: 'smooth' }); };

window.addEventListener('scroll', () => {
    // Botão Voltar ao Topo
    const btnTopo = document.getElementById('btn-topo');
    if (btnTopo) {
        if (window.scrollY > 300) btnTopo.style.display = 'flex';
        else btnTopo.style.display = 'none';
    }

    // Scroll Infinito (Paginação)
    if (carregandoScroll) return; 
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 200) {
        carregandoScroll = true;
        carregarMaisItens();
        setTimeout(() => { carregandoScroll = false; }, 100);
    }
});
// ============================================================================
// UX DOS FILTROS AVANÇADOS
// ============================================================================
window.destacarFiltro = function(selectElement, valorPadrao = "Todos") {
    if (selectElement.value !== valorPadrao) {
        selectElement.style.borderColor = "#3b82f6"; // Borda azul quando ativo
        selectElement.style.background = "rgba(59, 130, 246, 0.05)";
    } else {
        selectElement.style.borderColor = "#333"; // Volta ao normal
        selectElement.style.background = "#0f0f11";
    }
};

window.resetarFiltrosAvancados = function() {
    const s1 = document.getElementById("select-meu-status");
    const s2 = document.getElementById("select-status");
    const s3 = document.getElementById("select-ordem");
    
    if(s1) { s1.value = "Todos"; window.destacarFiltro(s1); }
    if(s2) { s2.value = "Todos"; window.destacarFiltro(s2); }
    if(s3) { s3.value = "az"; window.destacarFiltro(s3, "az"); }
    
    window.aplicarFiltros();
};
// ============================================================================
// 10. MEGA PACOTE PREMIUM (Atalhos, Temas, Estatísticas e Diário)
// ============================================================================

// 1. Teclas de Atalho Nativas
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        if (document.getElementById('modal-form-fundo')?.style.display === 'flex') window.fecharModalForm();
        else if (document.getElementById('modal-fundo')?.style.display === 'flex') window.fecharModal();
        else if (document.getElementById('modal-duplicata-fundo')?.style.display === 'flex') document.getElementById('modal-duplicata-fundo').style.display = 'none';
    }
    if (e.ctrlKey && e.key === 'f') {
        e.preventDefault();
        document.getElementById('barra-pesquisa')?.focus();
    }
});

// 2. Personalização de Temas (Cores)
window.toggleThemeMenu = () => {
    const menu = document.getElementById('theme-picker-menu');
    menu.style.display = menu.style.display === 'flex' ? 'none' : 'flex';
};

window.mudarCorTema = (corBase, corHover) => {
    document.documentElement.style.setProperty('--primary', corBase);
    document.documentElement.style.setProperty('--primary-hover', corHover);
    localStorage.setItem('tema-cor-base', corBase);
    localStorage.setItem('tema-cor-hover', corHover);
    document.getElementById('theme-picker-menu').style.display = 'none';
};

// Carregar o tema salvo quando o programa abre
if(localStorage.getItem('tema-cor-base')) {
    document.documentElement.style.setProperty('--primary', localStorage.getItem('tema-cor-base'));
    document.documentElement.style.setProperty('--primary-hover', localStorage.getItem('tema-cor-hover'));
}

// 3. Sistema de Estatísticas (Atualizado sozinho)
window.atualizarEstatisticas = () => {
    let totalCaps = 0; 
    let totalFins = 0; 
    acervo.forEach(obra => {
        if (obra.titulo !== "_LIST_MARKER_") {
            totalCaps += parseInt(obra.capitulo) || 0;
            if (obra.meuStatus === "Finalizado") totalFins++;
        }
    });
    if(document.getElementById('stat-capitulos')) document.getElementById('stat-capitulos').innerText = totalCaps;
    if(document.getElementById('stat-finalizados')) document.getElementById('stat-finalizados').innerText = totalFins;
};

// Faz as estatísticas recalcularem sempre que a tela atualizar
const renderOriginal = window.aplicarFiltros;
window.aplicarFiltros = () => {
    if(renderOriginal) renderOriginal();
    window.atualizarEstatisticas();
};

// 4. Salvar o Diário Automaticamente ao digitar no modal
window.atualizarDiario = async function() {
    const texto = document.getElementById("modal-diario-editavel").value;
    try {
        await updateDoc(doc(db, "mangas", idAbertoNoModal), { diario: texto });
        
        // Atualiza a variável local para não sumir ao recarregar o modal
        const obraAtual = acervo.find(i => i.idFirebase === idAbertoNoModal);
        if (obraAtual) obraAtual.diario = texto;
        
        window.mostrarToast("Diário guardado em segurança!", "success");
    } catch(err) {
        window.mostrarToast("Erro ao guardar anotação.", "error");
    }
};

// Suporte de toque em tablets para o cartão flutuante
if (window.matchMedia('(hover: none) and (pointer: coarse)').matches) {
    document.addEventListener('click', (e) => {
        const cartao = e.target.closest('.cartao-poster');

        // Clicou fora de qualquer cartão: fecha pré-visualizações abertas
        if (!cartao) {
            document.querySelectorAll('.cartao-poster.ativo-touch')
                .forEach(el => el.classList.remove('ativo-touch'));
            return;
        }

        // Se o utilizador carregou num botão interno (-, +, etc.), deixa seguir
        if (e.target.closest('button')) return;

        // Primeiro toque revela o cartão sobre a capa em vez de abrir logo o modal
        if (!cartao.classList.contains('ativo-touch')) {
            e.preventDefault();
            e.stopPropagation();

            document.querySelectorAll('.cartao-poster.ativo-touch')
                .forEach(el => {
                    if (el !== cartao) el.classList.remove('ativo-touch');
                });

            cartao.classList.add('ativo-touch');
        }
    }, true);
}
