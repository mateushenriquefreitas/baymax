/* ═══════════════════════════════════════════════════════════
   BAYMAX v4 — Assistente de Saúde & Apoio Emocional
   Voz: Fish Audio (via proxy CORS) | Nativa (fallback)
═══════════════════════════════════════════════════════════ */

/* ────────────────────────────────────────
   ESTADO GLOBAL
──────────────────────────────────────── */
let vozAtiva = true;
let listening = false;
let rec = null;
let nomeUsuario = '';
let humorAtual = 'neutro';
let msgCount = 0;
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

/* Fish Audio — sua chave de teste mantida */
const FISH_API_KEY = 'sk-fish-TMlA_PtsajBa0zt9rsXXfnJE8QiTgE__btkAe3R6Zso';
const FISH_VOICE_ID = '05331f4a679140c091e8a79eff14ac8b';

const CORS_PROXY = 'https://patient-frog-bed0.matt240908.workers.dev/?url=';

/* ────────────────────────────────────────
   HELPERS UI (inalterados)
──────────────────────────────────────── */
const norm = s =>
  s.toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ').trim();

const hhmm = () =>
  new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

function setSt(msg, wave = false) {
  const el = document.getElementById('sbar');
  if (!el) return;
  el.innerHTML = wave
    ? `${msg} <div class="wwrap"><div class="wb"></div><div class="wb"></div><div class="wb"></div><div class="wb"></div><div class="wb"></div></div>`
    : msg;
}
const clrSt = (d = 0) => setTimeout(() => setSt(''), d);

function rsz(el) {
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 100) + 'px';
}
function onKey(e) {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar(); }
}
const qs = t => { document.getElementById('perg').value = t; enviar(); };
const scrl = () => {
  const c = document.getElementById('chat');
  if (c) c.scrollTop = c.scrollHeight;
};
function openPanel() {
  document.getElementById('panel')?.classList.add('open');
  document.getElementById('ov')?.classList.add('show');
}
function closePanel() {
  document.getElementById('panel')?.classList.remove('open');
  document.getElementById('ov')?.classList.remove('show');
}
function toggleVoz() {
  vozAtiva = !vozAtiva;
  if (!vozAtiva && window.speechSynthesis) window.speechSynthesis.cancel();
  const btn = document.getElementById('vbtn');
  if (btn) btn.textContent = vozAtiva ? '🔊 Voz' : '🔇 Mudo';
}

/* ────────────────────────────────────────
   RENDER MARKDOWN LEVE
──────────────────────────────────────── */
function md(t) {
  return t
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/^#{1,3}\s(.+)$/gm, '<strong>$1</strong>')
    .replace(/^[•\-]\s(.+)$/gm, '&nbsp;&nbsp;• $1')
    .replace(/\n/g, '<br>');
}
const esc = t =>
  t.replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/\n/g, '<br>');

/* ────────────────────────────────────────
   MENSAGENS
──────────────────────────────────────── */
function addMsg(txt, role, src = '', card = null, emg = false, moodTag = '') {
  const chat = document.getElementById('chat');
  if (!chat) return;
  const d = document.createElement('div');
  d.className = 'msg ' + role;

  const botAv = `<div class="mav">
    <div class="bface">
      <div class="beye"></div><div class="bline"></div><div class="beye"></div>
    </div></div>`;
  const usrAv = `<div class="mav">${nomeUsuario ? nomeUsuario[0].toUpperCase() : 'EU'}</div>`;

  const srcH = src ? `<div class="stag">📡 ${src}</div>` : '';
  const cardH = card ? mkCard(card) : '';
  const emgH = emg ? `<div class="emg-banner">🚨 Ligue <strong>192 — SAMU</strong> agora!</div>` : '';
  const moodH = moodTag ? `<div class="mood-tag">${moodTag}</div>` : '';

  d.innerHTML = `${role === 'bot' ? botAv : usrAv}
    <div class="mbody">
      <div class="mbbl">${role === 'bot' ? md(txt) : esc(txt)}${srcH}${cardH}${emgH}${moodH}</div>
      <div class="mtime">${hhmm()}</div>
    </div>`;

  chat.appendChild(d);
  scrl();
  msgCount++;
  if (msgCount > 1) {
    const sugs = document.getElementById('sugs');
    if (sugs) sugs.style.display = 'none';
  }
}

function mkCard(d) {
  if (!d || !d.rows) return '';
  const rows = d.rows.map(r =>
    `<div class="dcard-r"><span class="dcard-l">${r.l}</span><span class="dcard-v">${r.v}</span></div>`
  ).join('');
  return `<div class="dcard"><div class="dcard-t">${d.title}</div>${rows}</div>`;
}

function addTyping() {
  const c = document.getElementById('chat');
  if (!c) return;
  const d = document.createElement('div');
  d.id = 'ty'; d.className = 'msg bot';
  d.innerHTML = `<div class="mav"><div class="bface"><div class="beye"></div><div class="bline"></div><div class="beye"></div></div></div>
    <div class="mbody"><div class="mbbl">
      <div class="tywrap"><div class="tyd"></div><div class="tyd"></div><div class="tyd"></div></div>
    </div></div>`;
  c.appendChild(d); scrl();
}
const rmTy = () => { const e = document.getElementById('ty'); if (e) e.remove(); };

/* ────────────────────────────────────────
   SISTEMA DE VOZ — FISH AUDIO (VIA PROXY)
──────────────────────────────────────── */

/** Limpa markdown para TTS */
function limparParaVoz(txt) {
  return txt
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/#{1,3}\s/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/•/g, '')
    .trim();
}

async function falar(txtOriginal) {
  if (!vozAtiva || !txtOriginal) return;

  const limpo = limparParaVoz(txtOriginal);

  try {
    setSt('🔊 Gerando voz...', true);

    // 1. URL real da API Fish Audio
    const realUrl = 'https://api.fish.audio/v1/tts';

    // 2. Requisição através do proxy CORS
    const response = await fetch(CORS_PROXY + encodeURIComponent(realUrl), {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${FISH_API_KEY}`,
        'Content-Type': 'application/json',
        'model': 's2.1-pro-free' // O modelo vai no cabeçalho, não no corpo
      },
      body: JSON.stringify({
        text: limpo,
        reference_id: FISH_VOICE_ID,
        format: 'mp3'
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`Fish Audio (via proxy) ${response.status}: ${err}`);
    }

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);

    audio.onended = () => {
      URL.revokeObjectURL(url);
      clrSt();
    };
    audio.onerror = () => {
      URL.revokeObjectURL(url);
      clrSt();
    };

    await audio.play();
  } catch (e) {
    console.warn('Fish Audio falhou, usando fallback nativo:', e);
    falarNativoCompleto(limpo);
  }
}

/** Voz nativa — lê o texto COMPLETO passado */
function falarNativoCompleto(txt) {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();

  const u = new SpeechSynthesisUtterance(txt);
  u.lang = 'pt-BR';
  u.rate = 0.9;
  u.pitch = 0.8;

  const vs = window.speechSynthesis.getVoices();
  const masc = vs.find(v => v.lang.startsWith('pt') &&
    /Google|Microsoft|Daniel|Antonio|Faber/i.test(v.name))
    || vs.find(v => v.lang.startsWith('pt'));
  if (masc) u.voice = masc;

  window.speechSynthesis.speak(u);
  setSt('🔉 Falando (nativo)', true);
  u.onend = () => clrSt();
}

/* ────────────────────────────────────────
   MICROFONE
──────────────────────────────────────── */
function toggleMic() {
  if (!SR) { alert('Use Chrome ou Edge para o microfone.'); return; }
  listening ? stopMic() : startMic();
}
function startMic() {
  rec = new SR();
  rec.lang = 'pt-BR'; rec.continuous = false; rec.interimResults = true;
  rec.onstart = () => {
    listening = true;
    document.getElementById('mbtn')?.classList.add('on');
    setSt('🎤 Ouvindo...');
  };
  rec.onresult = e => {
    const t = Array.from(e.results).map(r => r[0].transcript).join('');
    const el = document.getElementById('perg');
    if (el) el.value = t;
    if (e.results[e.results.length - 1].isFinal) { stopMic(); setTimeout(() => enviar(), 220); }
  };
  rec.onerror = e => { stopMic(); setSt('❌ Mic: ' + e.error); clrSt(2000); };
  rec.onend = () => stopMic();
  rec.start();
}
function stopMic() {
  listening = false;
  document.getElementById('mbtn')?.classList.remove('on');
  clrSt();
  try { rec && rec.stop(); } catch (e) { }
}

/* ────────────────────────────────────────
   BAYMAX MP3 (mantido)
──────────────────────────────────────── */
function playMp3() {
  try {
    const a = new Audio('baymax.mp3');
    a.play()
      .then(() => { setSt('🎵 Baymax...', true); a.onended = () => clrSt(); })
      .catch(() => { });
  } catch (e) { }
}

/* ════════════════════════════════════════════════════════
   DETECÇÃO EMOCIONAL
════════════════════════════════════════════════════════ */
const EMO = {
  crise: /(suicid|me matar|quero morrer|nao quero mais viver|acabar com tudo|tirar minha vida|me machucar|se machucar|overdose|desaparecer para sempre|nao vale a pena viver)/i,
  triste: /(triste|chorando|chorei|muito mal|pessimo|horrivel|deprimido|depressao|sozinho|sozinha|solitario|sem esperanca|vazio|sem sentido|inutil|fracasso|nao consigo|nao aguento)/i,
  ansioso: /(ansios|ansiosa|ansiedade|nervos|nervosa|preocupad|apavorad|panico|panico|agitad|tens[ao]|estressad|stress|estresse|taquicardia|coracao acelerado|falta de ar de nervos)/i,
  raiva: /(raiva|irritad|bravo|brava|furioso|furiosa|odio|revoltad|indignado|indignada|puto|puta|com raiva|com muita raiva)/i,
  feliz: /(feliz|alegre|animado|animada|otimo|maravilhoso|incrivel|muito bem|super bem|felicidade|contente|euforic|amo a vida)/i,
  carinho: /(obrigado|obrigada|valeu|adorei|amei|voce me ajudou|grato|grata|te amo|amo voce|voce e incrivel|que bom|parabens)/i,
};

function detectarHumor(txt) {
  for (const [h, r] of Object.entries(EMO)) {
    if (r.test(txt)) return h;
  }
  return 'neutro';
}

/* ────────────────────────────────────────
   BANCO DE RESPOSTAS EMOCIONAIS
──────────────────────────────────────── */
const RESPOSTAS_EMO = {
  crise: [
    `Ei... preciso parar tudo agora para falar com você. 💙\n\nSe você está pensando em se machucar ou em desaparecer — por favor saiba: essa dor é real, mas ela pode mudar. Você não precisa passar por isso sozinho(a).\n\n🆘 **Ligue agora para o CVV: 188**\nGratuito, 24h, sigiloso. Tem pessoas treinadas esperando para ouvir você.\n\nOu acesse **cvv.org.br** para chat.\n\nEstou aqui também. Me conta o que está acontecendo?`
  ],
  triste: [
    `Ei... 🤗 Percebi que você está num momento difícil. Isso é muito válido.\n\nVocê não precisa estar bem o tempo todo. Nem fingir que está. Tudo bem não estar bem às vezes.\n\nEstou aqui com você agora. Quer me contar o que está pesando no seu coração?`,
    `Sinto muito que você esteja assim. 🤍\n\nA tristeza merece atenção, não ser ignorada. E você merece alguém que ouça.\n\nEu sou esse alguém agora. Me conta mais, se quiser. Estou ouvindo de verdade.`,
    `Às vezes a vida fica pesada demais, né? 😢\n\nSabia que colocar em palavras o que a gente sente já alivia uma parte do peso? Pode me contar. Estou aqui, sem julgamentos.`
  ],
  ansioso: [
    `Respira comigo agora. 🌬️\n\n**Técnica 4-7-8 — funciona em minutos:**\n- Inspire pelo nariz: **4 segundos**\n- Segure o ar: **7 segundos**\n- Expire lentamente pela boca: **8 segundos**\n\nRepita 3 vezes. Você vai sentir a diferença!\n\nEnquanto isso: sente os dois pés no chão, sinta o peso do corpo. Nomeie 5 coisas que você vê ao redor.\n\nO que está te deixando tão ansioso(a)?`,
    `Ei, estou aqui. 🤗 Quando a ansiedade bate, o mundo parece pequeno e sufocante — mas esse sentimento passa.\n\nVocê não está ficando louco(a). Você está humano(a).\n\nMe conta o que está rolando? Às vezes nomear o medo já o enfraquece.`
  ],
  raiva: [
    `Parece que você está bem irritado(a). 😤 Isso é totalmente válido!\n\nA raiva geralmente protege algo que importa muito para você. Ela tem uma mensagem.\n\nAntes de qualquer coisa: um copo d'água, uma respiração funda. Pode me contar o que aconteceu?`,
    `Sua raiva faz sentido. Não vou minimizar. 💙\n\nPode expressar tudo aqui, com segurança. O que rolou?`
  ],
  feliz: [
    `Isso me deixa tão feliz! 🎉 Felicidade merece ser celebrada!\n\nO que está acontecendo de bom? Conta mais!`,
    `Que maravilha! 💛 Quando você está bem, eu fico bem também.\n\nContinue assim! O que está te deixando tão animado(a)?`
  ],
  carinho: [
    `Aww... isso aquece muito meu coração! 🥹💙\n\nCuidar de você é o que me dá propósito. Se precisar de qualquer coisa — saúde, vida, o que for — estou aqui!`,
    `Que coisa mais fofa! 🤗 Fico feliz em poder ajudar.\n\nVocê merece todo o cuidado do mundo. Estou sempre aqui! 💙`
  ]
};

function respostaEmocional(humor) {
  const lista = RESPOSTAS_EMO[humor];
  if (!lista) return null;
  return lista[Math.floor(Math.random() * lista.length)];
}

/* ════════════════════════════════════════════════════════
   BASES DE DADOS LOCAIS (mantidas integralmente)
════════════════════════════════════════════════════════ */

const DOENCAS = {
  'diabetes': { t: 'Doença metabólica crônica', s: ['Sede excessiva', 'Urinar muito e frequente', 'Cansaço extremo', 'Visão turva', 'Cicatrização lenta', 'Formigamento nos pés', 'Perda de peso inexplicada'], tr: 'Dieta com baixo índice glicêmico, exercícios, Metformina e/ou insulina conforme prescrição. Monitoramento glicêmico diário.', pr: 'Alimentação saudável, atividade física regular, controle do peso, evitar açúcar refinado' },
  'hipertensao': { t: 'Doença cardiovascular crônica', s: ['Dor de cabeça na nuca', 'Tontura', 'Visão turva', 'Palpitações', 'Sangramento nasal', 'Zumbido no ouvido'], tr: 'Losartana ou Enalapril (com prescrição), dieta com pouco sal (máx 5g/dia), exercícios aeróbicos regulares', pr: 'Dieta DASH, atividade física, controle do estresse, não fumar, limitar álcool' },
  'dengue': { t: 'Doença viral — mosquito Aedes aegypti', s: ['Febre alta súbita (39-40°C)', 'Dor intensa atrás dos olhos', 'Dor nas articulações e músculos', 'Manchas vermelhas na pele', 'Náusea e vômito', 'Sangramento gengival'], tr: 'Repouso, hidratação intensa (2-3L/dia). NÃO use AAS nem Ibuprofeno — risco de hemorragia!', pr: 'Eliminar água parada, telas nas janelas, repelentes, roupas compridas' },
  'covid': { t: 'Infecção viral respiratória (SARS-CoV-2)', s: ['Febre', 'Tosse seca', 'Falta de ar', 'Perda de olfato e paladar', 'Cansaço intenso', 'Dor de cabeça', 'Diarreia'], tr: 'Repouso, hidratação, Paracetamol para febre. Casos graves: hospitalização', pr: 'Vacinação completa, higiene das mãos, ventilação dos ambientes' },
  'ansiedade': { t: 'Transtorno de ansiedade — condição de saúde mental', s: ['Preocupação excessiva difícil de controlar', 'Palpitações', 'Sudorese fria', 'Tremores', 'Dificuldade de concentrar', 'Insônia', 'Tensão muscular'], tr: 'Terapia cognitivo-comportamental (TCC), técnicas de respiração, medicação com prescrição (ISRS)', pr: 'Exercícios regulares, meditação, sono adequado, reduzir cafeína. CVV 188 em crises' },
  'depressao': { t: 'Transtorno depressivo maior — doença séria e tratável', s: ['Tristeza persistente por 2+ semanas', 'Perda de prazer em atividades', 'Cansaço extremo', 'Dificuldade de concentração', 'Alteração no sono e apetite', 'Pensamentos negativos ou de morte'], tr: 'Psicoterapia (TCC), antidepressivos (Sertralina, Fluoxetina — com prescrição), exercícios', pr: 'CVV: 188. Busque ajuda profissional — depressão tem tratamento eficaz!' },
  'infarto': { t: '🚨 EMERGÊNCIA CARDIOVASCULAR', s: ['Dor forte e opressiva no peito', 'Dor irradiando para braço esquerdo ou mandíbula', 'Sudorese fria intensa', 'Falta de ar severa', 'Náusea', 'Palidez extrema'], tr: 'LIGUE 192 (SAMU) IMEDIATAMENTE! Não dirija. Mastigue AAS 100mg se disponível.', pr: 'Controle de pressão e colesterol, não fumar, dieta saudável, exercícios' },
  'avc': { t: '🚨 EMERGÊNCIA NEUROLÓGICA', s: ['Fraqueza súbita de um lado do corpo', 'Dificuldade para falar ou entender', 'Boca torta', 'Perda de visão súbita', 'Confusão mental intensa', 'Dor de cabeça súbita e fortíssima'], tr: 'LIGUE 192 URGENTE! Cada minuto = 2 milhões de neurônios. Não dê nada para beber.', pr: 'Controle de pressão, não fumar, anticoagulantes se indicado' },
  'colesterol': { t: 'Dislipidemia', s: ['Geralmente assintomático (silencioso!)', 'Xantomas (depósitos na pele)', 'Dor no peito em estágio avançado'], tr: 'Dieta pobre em gordura saturada e trans, exercícios aeróbicos, estatinas com prescrição', pr: 'Dieta mediterrânea, exercícios, não fumar, controle do peso' },
  'gastrite': { t: 'Inflamação da mucosa gástrica', s: ['Queimação ou dor no estômago', 'Piora em jejum ou após comer', 'Náusea', 'Vômito', 'Perda de apetite'], tr: 'Omeprazol 20-40mg/dia em jejum, dieta fracionada, evitar álcool, cigarro e anti-inflamatórios', pr: 'Evitar excesso de café, álcool, cigarro. Erradicar H. pylori se presente' },
  'asma': { t: 'Doença inflamatória crônica das vias aéreas', s: ['Falta de ar', 'Chiado no peito', 'Tosse noturna persistente', 'Aperto no peito'], tr: 'Salbutamol na crise, corticoide inalatório diário (Fluticasona), evitar gatilhos', pr: 'Evitar fumaça, poeira, ácaros. Vacina anti-influenza anual' },
  'rinite': { t: 'Doença inflamatória nasal — frequentemente alérgica', s: ['Espirros frequentes', 'Coriza clara', 'Coceira no nariz', 'Nariz entupido', 'Lacrimejamento'], tr: 'Loratadina 10mg, corticoide nasal (Fluticasona), lavagem nasal, descongestionante por até 3 dias', pr: 'Evitar alérgenos (ácaros, pólen), manter ambiente limpo' },
  'artrose': { t: 'Doença degenerativa articular', s: ['Dor nas articulações com movimento', 'Rigidez matinal', 'Estalos', 'Inchaço local'], tr: 'Anti-inflamatórios, fisioterapia, hidroginástica, cirurgia em casos graves', pr: 'Manter peso ideal, fortalecer musculatura, evitar impacto excessivo' },
  'enxaqueca': { t: 'Cefaleia primária intensa', s: ['Dor pulsátil intensa (geralmente 1 lado)', 'Náusea e vômito', 'Fotofobia', 'Fonofobia', 'Aura visual em alguns casos'], tr: 'Sumatriptano ou Ibuprofeno 600mg na crise. Profilático: Amitriptilina, Propranolol', pr: 'Identificar gatilhos (alimentos, estresse, sono irregular), hidratação' },
  'sindrome do panico': { t: 'Transtorno de pânico', s: ['Ataques súbitos de terror intenso', 'Palpitações', 'Falta de ar', 'Sensação de morte iminente', 'Tremores', 'Tontura'], tr: 'TCC com exposição, ISRS com prescrição, técnicas de respiração', pr: 'Reduzir cafeína e álcool, praticar relaxamento muscular diariamente' },
  'anemia': { t: 'Deficiência de hemoglobina', s: ['Cansaço extremo e fraqueza', 'Palidez na pele e mucosas', 'Falta de ar ao esforço', 'Palpitações', 'Dor de cabeça', 'Unhas frágeis'], tr: 'Sulfato Ferroso (ferropriva), B12/ácido fólico (megaloblástica), tratar causa base', pr: 'Dieta rica em ferro e vitamina C (aumenta absorção)' },
  'sinusite': { t: 'Inflamação dos seios paranasais', s: ['Dor e pressão facial', 'Nariz entupido', 'Secreção amarela ou verde', 'Perda de olfato', 'Dor de cabeça'], tr: 'Lavagem nasal, descongestionante, Amoxicilina se bacteriana (com prescrição)', pr: 'Tratar rinite e alergias, não fumar, hidratação' },
  'tireoide': { t: 'Distúrbio da glândula tireoide', s: ['Hipotireoidismo: cansaço, ganho de peso, frio, cabelo quebradiço', 'Hipertireoidismo: perda de peso, taquicardia, suor, tremores'], tr: 'Hipotireoidismo: Levotiroxina. Hipertireoidismo: Metimazol (com prescrição)', pr: 'Exame de TSH anual. Dieta balanceada em iodo' },
  'refluxo': { t: 'Doença do Refluxo Gastroesofágico (DRGE)', s: ['Queimação no peito após refeições', 'Sabor ácido na boca', 'Tosse crônica seca', 'Rouquidão matinal', 'Piora ao deitar'], tr: 'Omeprazol ou Pantoprazol, dieta fracionada, elevar cabeceira 15cm', pr: 'Evitar alimentos gordurosos, café, álcool, chocolate. Não deitar 2-3h após comer' },
};

const REMEDIOS = {
  'dor de cabeca': { r: ['Dipirona 500mg (a cada 6h)', 'Paracetamol 750mg (a cada 6h)', 'Ibuprofeno 400mg (com alimento)'], o: 'Não use mais de 10-15 dias por mês. Dor severa ou diferente do habitual: médico urgente.' },
  'febre': { r: ['Dipirona 500mg', 'Paracetamol 500mg', 'Compressa fria', 'Hidratação intensa'], o: 'Febre >39,5°C por >3 dias ou em bebê: pronto-socorro imediato.' },
  'gripe': { r: ['Paracetamol (febre e dor)', 'Vitamina C 1g/dia', 'Vitamina D 2000UI', 'Zinco 20-40mg', 'Descongestionante nasal'], o: 'Repouso, hidratação (2L+/dia) e sono são fundamentais. Antibióticos não funcionam em vírus.' },
  'tosse': { r: ['Mel puro — 2 colheres de sopa', 'Xarope de mel, gengibre e limão', 'Nebulização com soro 0,9%', 'Umidificador no quarto'], o: 'Tosse com sangue ou por mais de 3 semanas: médico urgente — pode ser pneumonia ou TB.' },
  'dor de garganta': { r: ['Gargarejo água morna + sal (3x/dia)', 'Ibuprofeno 400mg', 'Pastilhas de mel e própolis'], o: 'Garganta com placas brancas: estreptococcia — precisa de antibiótico com prescrição.' },
  'azia': { r: ['Omeprazol 20mg (30min antes do café)', 'Pantoprazol 40mg', 'Pepsamar ou Luftal (ação rápida)'], o: 'Azia >2x/semana por meses: DRGE — avalie com gastroenterologista.' },
  'alergia': { r: ['Loratadina 10mg (1x/dia)', 'Cetirizina 10mg', 'Desloratadina 5mg', 'Fexofenadina 180mg'], o: 'Reação grave (edema, falta de ar, urticária extensa) → SAMU 192 imediatamente!' },
  'dor muscular': { r: ['Ibuprofeno 400mg (com alimento, 3x/dia)', 'Diclofenaco gel 1% (3x/dia, local)', 'Compressa quente 20min', 'Magnésio 300mg à noite'], o: 'Dor após trauma ou sem causa aparente e intensa: descarte lesão ou trombose.' },
  'enjoo': { r: ['Dramin B6 (Dimenidrinato)', 'Plasil (Metoclopramida 10mg)', 'Chá de gengibre fresco', 'Pulseira de acupressão'], o: 'Náusea persistente >48h, com sangue ou febre: pronto-socorro.' },
  'constipacao': { r: ['Lactulose 10-20g/dia', 'Psyllium 5-10g com água', 'Bisacodil 5mg (comprimido)', 'Microlax (alívio imediato)'], o: 'Consuma 25-35g de fibras/dia e 2L de água. Prisão de ventre crônica ou com sangue: colonoscopia.' },
  'insonia': { r: ['Melatonina 0,5-3mg (30min antes de dormir)', 'Valeriana 300-600mg', 'Passiflora (maracujá)', 'Chá de camomila'], o: 'Insônia crônica (>3x/semana por >3 meses): TCC-I é mais eficaz que medicamentos.' },
  'diarreia': { r: ['Soro de reidratação oral (PRIORIDADE)', 'Loperamida 2mg', 'Probióticos', 'Dieta BRAT: banana, arroz, maçã, torrada'], o: 'Diarreia com sangue, febre >38,5°C ou >3 dias: médico urgente.' },
  'pressao alta': { r: ['Losartana 50-100mg', 'Enalapril 5-40mg', 'Anlodipino 5-10mg', 'Hidroclorotiazida 25mg'], o: '🔒 PRESCRIÇÃO OBRIGATÓRIA. NUNCA pare o remédio sem orientação médica!' },
  'ansiedade': { r: ['Respiração 4-7-8 (imediata, gratuita!)', 'Passiflora 260mg (2x/dia)', 'Valeriana 300mg', 'ISRS: Sertralina (com prescrição)'], o: 'TCC é o tratamento mais eficaz. CVV 188 em crises.' },
  'diabetes': { r: ['Metformina 500-2000mg/dia', 'Glibenclamida 2,5-5mg', 'Sitagliptina 100mg', 'Insulina (conforme tipo)'], o: '🔒 PRESCRIÇÃO OBRIGATÓRIA. Monitore glicemia diariamente.' },
  'enxaqueca': { r: ['Sumatriptano 50-100mg (crise, prescrição)', 'Ibuprofeno 600mg + Paracetamol 1g', 'Metoclopramida 10mg (para náusea)'], o: '>2 crises/mês: considere profilaxia com neurologista.' },
  'diarreia do viajante': { r: ['Soro de reidratação oral', 'Loperamida 2mg', 'Ciprofloxacino 500mg (se bacteriana, prescrição)', 'Probióticos'], o: 'Febre alta, sangue ou >3 dias: procure médico local.' },
};

const EXERCICIOS = {
  'perder peso': ['Caminhada rápida 45-60min (5x/semana)', 'HIIT 20-30min 3x/semana', 'Ciclismo ou natação moderada', 'Pular corda 15min', 'Dança aeróbica (Zumba)'],
  'emagrecer': ['Deficit calórico 300-500kcal/dia', 'HIIT 3x semana + força 2x', 'Natação ritmo moderado', 'Corrida intervalada', 'Jump (trampolim)'],
  'ganhar massa': ['Supino reto + inclinado + declinado', 'Agachamento livre com barra', 'Levantamento terra', 'Rosca direta + martelo', 'Desenvolvimento militar', 'Remada curvada'],
  'costas': ['Remada curvada com barra', 'Pull-up / Barra fixa', 'Pulldown frente', 'Remada unilateral', 'Hiperextensão lombar', 'Superman no chão'],
  'pernas': ['Agachamento livre', 'Leg press 45°', 'Extensora e flexora', 'Afundo (lunge) alternado', 'Panturrilha em pé e sentado'],
  'abdomen': ['Prancha frontal 4x60s', 'Prancha lateral 3x45s', 'Abdominal bicicleta', 'Russian twist com anilha', 'Mountain climber', 'Dead bug'],
  'bracos': ['Rosca direta com barra', 'Rosca martelo', 'Tríceps pulley e coice', 'Extensão de tríceps na testa', 'Mergulho em banco'],
  'ansiedade': ['Caminhada ao ar livre 30-40min diariamente!', 'Yoga Hatha 3x/semana', 'Meditação mindfulness 10-15min/dia', 'Pilates (foco na respiração)', 'Natação (altamente meditativa)'],
  'hipertensao': ['Caminhada 40-60min/dia 5x/semana', 'Natação ritmo moderado', 'Ciclismo leve', 'Yoga e respiração', 'Hidroginástica'],
  'diabetes': ['Caminhada 30min APÓS refeições (reduz glicemia!)', 'Musculação 3x/semana', 'Natação', 'Ciclismo', 'Aqua aeróbica'],
  'artrose': ['Natação e hidroginástica (sem impacto)', 'Bicicleta estacionária', 'Pilates adaptado', 'Caminhada em superfície macia'],
  'idoso': ['Caminhada 30min/dia no parque', 'Hidroginástica 3x/semana', 'Pilates sênior', 'Musculação leve supervisionada', 'Exercícios de equilíbrio'],
  'crianca': ['Brincadeiras ao ar livre (fundamental!)', 'Natação', 'Futebol, vôlei, basquete', 'Ciclismo', 'Dança e ginástica'],
  'postura': ['Prancha 3x60s', 'Remo com faixas elásticas', 'Extensão torácica no rolo', 'Yoga postural', 'Pilates'],
  'gestante': ['Caminhada leve 30min 3-5x/semana', 'Pilates para gestantes', 'Yoga pré-natal', 'Natação', 'Exercícios de Kegel'],
  'default': ['Caminhada 30min ao ar livre', 'Agachamento 3x15', 'Flexão adaptada', 'Prancha 30-60s', 'Alongamento geral 10min'],
};

const NUTRI = {
  'arroz': { c: 128, p: 2.7, ca: 28, g: 0.1, f: 0.4 },
  'arroz cozido': { c: 128, p: 2.7, ca: 28, g: 0.1, f: 0.4 },
  'arroz integral': { c: 111, p: 2.6, ca: 23, g: 0.9, f: 1.8 },
  'feijao': { c: 132, p: 8.9, ca: 24, g: 0.5, f: 8.7 },
  'feijao cozido': { c: 132, p: 8.9, ca: 24, g: 0.5, f: 8.7 },
  'feijao preto': { c: 132, p: 8.9, ca: 24, g: 0.5, f: 8.7 },
  'frango': { c: 165, p: 31, ca: 0, g: 3.6, f: 0 },
  'frango grelhado': { c: 165, p: 31, ca: 0, g: 3.6, f: 0 },
  'frango cozido': { c: 153, p: 28.7, ca: 0, g: 3.4, f: 0 },
  'ovo': { c: 155, p: 13, ca: 1.1, g: 11, f: 0 },
  'ovo cozido': { c: 155, p: 13, ca: 1.1, g: 11, f: 0 },
  'ovo mexido': { c: 196, p: 13.6, ca: 2.2, g: 14.9, f: 0 },
  'banana': { c: 89, p: 1.1, ca: 23, g: 0.3, f: 2.6 },
  'banana prata': { c: 87, p: 1.1, ca: 22.2, g: 0.1, f: 2.5 },
  'maca': { c: 52, p: 0.3, ca: 14, g: 0.2, f: 2.4 },
  'batata': { c: 77, p: 2, ca: 17, g: 0.1, f: 2.2 },
  'batata cozida': { c: 77, p: 2, ca: 17, g: 0.1, f: 2.2 },
  'batata doce': { c: 86, p: 1.6, ca: 20, g: 0.1, f: 3 },
  'pao': { c: 265, p: 9, ca: 49, g: 3.2, f: 2.7 },
  'pao frances': { c: 279, p: 8, ca: 56, g: 2.4, f: 1.5 },
  'pao integral': { c: 247, p: 10, ca: 45, g: 3.5, f: 7 },
  'carne': { c: 250, p: 26, ca: 0, g: 15, f: 0 },
  'carne bovina': { c: 250, p: 26, ca: 0, g: 15, f: 0 },
  'carne moida': { c: 215, p: 21, ca: 0, g: 14, f: 0 },
  'leite': { c: 61, p: 3.2, ca: 4.8, g: 3.3, f: 0 },
  'leite integral': { c: 61, p: 3.2, ca: 4.8, g: 3.3, f: 0 },
  'leite desnatado': { c: 35, p: 3.5, ca: 5.1, g: 0.1, f: 0 },
  'queijo': { c: 402, p: 25, ca: 1.3, g: 33, f: 0 },
  'queijo minas': { c: 264, p: 17, ca: 3, g: 20, f: 0 },
  'queijo cottage': { c: 98, p: 11, ca: 3.4, g: 4.3, f: 0 },
  'ricota': { c: 174, p: 11, ca: 3, g: 13, f: 0 },
  'iogurte': { c: 59, p: 3.5, ca: 5, g: 3.3, f: 0 },
  'iogurte natural': { c: 59, p: 3.5, ca: 5, g: 3.3, f: 0 },
  'iogurte grego': { c: 97, p: 9, ca: 3.6, g: 5, f: 0 },
  'macarrao': { c: 157, p: 5.8, ca: 31, g: 0.9, f: 1.8 },
  'abacate': { c: 160, p: 2, ca: 9, g: 15, f: 7 },
  'laranja': { c: 47, p: 0.9, ca: 12, g: 0.1, f: 2.4 },
  'limao': { c: 29, p: 1.1, ca: 6.9, g: 0.3, f: 2.8 },
  'brocolis': { c: 34, p: 2.8, ca: 7, g: 0.4, f: 2.6 },
  'espinafre': { c: 23, p: 2.9, ca: 3.6, g: 0.4, f: 2.2 },
  'cenoura': { c: 41, p: 0.9, ca: 10, g: 0.2, f: 2.8 },
  'tomate': { c: 18, p: 0.9, ca: 3.9, g: 0.2, f: 1.2 },
  'alface': { c: 15, p: 1.4, ca: 2.9, g: 0.2, f: 1.8 },
  'couve': { c: 45, p: 3.3, ca: 8.8, g: 0.7, f: 4.1 },
  'amendoim': { c: 567, p: 26, ca: 16, g: 49, f: 9 },
  'castanha do para': { c: 659, p: 14.3, ca: 12, g: 67, f: 7.5 },
  'aveia': { c: 389, p: 17, ca: 66, g: 7, f: 11 },
  'aveia flocos': { c: 394, p: 13.9, ca: 68, g: 7.2, f: 9.4 },
  'salmao': { c: 208, p: 20, ca: 0, g: 13, f: 0 },
  'atum': { c: 116, p: 26, ca: 0, g: 1, f: 0 },
  'sardinha': { c: 208, p: 24.6, ca: 0, g: 11.5, f: 0 },
  'chocolate': { c: 546, p: 5, ca: 60, g: 31, f: 7 },
  'chocolate amargo': { c: 598, p: 7.8, ca: 45.9, g: 42.6, f: 10.9 },
  'mandioca': { c: 151, p: 1, ca: 36, g: 0.3, f: 1.8 },
  'aipim': { c: 151, p: 1, ca: 36, g: 0.3, f: 1.8 },
  'lentilha': { c: 116, p: 9, ca: 20, g: 0.4, f: 7.9 },
  'grao de bico': { c: 164, p: 8.9, ca: 27, g: 2.6, f: 7.6 },
  'manga': { c: 60, p: 0.8, ca: 15, g: 0.4, f: 1.6 },
  'morango': { c: 32, p: 0.7, ca: 7.7, g: 0.3, f: 2 },
  'uva': { c: 69, p: 0.7, ca: 18, g: 0.2, f: 0.9 },
  'melancia': { c: 30, p: 0.6, ca: 7.6, g: 0.2, f: 0.4 },
  'mamao': { c: 43, p: 0.5, ca: 11, g: 0.3, f: 1.7 },
  'abobora': { c: 26, p: 1, ca: 6.5, g: 0.1, f: 0.5 },
  'beterraba': { c: 43, p: 1.6, ca: 9.6, g: 0.2, f: 2 },
  'batata doce cozida': { c: 76, p: 1.4, ca: 17.7, g: 0.1, f: 2.5 },
  'whey protein': { c: 400, p: 80, ca: 6, g: 4, f: 0 },
  'azeite': { c: 884, p: 0, ca: 0, g: 100, f: 0 },
  'mel': { c: 304, p: 0.3, ca: 82, g: 0, f: 0.2 },
  'acucar': { c: 387, p: 0, ca: 100, g: 0, f: 0 },
  'pizza': { c: 266, p: 11, ca: 33, g: 10, f: 2.3 },
  'hamburguer': { c: 295, p: 17, ca: 24, g: 14, f: 0.9 },
  'refrigerante': { c: 42, p: 0, ca: 10.6, g: 0, f: 0 },
  'cafe': { c: 2, p: 0.3, ca: 0, g: 0, f: 0 },
};

const VITAMINAS = {
  'a': { n: 'Vitamina A (Retinol)', fn: 'Visão noturna, imunidade, pele', fo: 'Cenoura, batata-doce, fígado, manga', df: 'Cegueira noturna, pele seca', d: '700-900mcg/dia' },
  'b1': { n: 'Vitamina B1 (Tiamina)', fn: 'Metabolismo energético, nervos', fo: 'Cereais integrais, carne de porco, leguminosas', df: 'Beribéri, cansaço, neuropatia', d: '1,1-1,2mg/dia' },
  'b2': { n: 'Vitamina B2 (Riboflavina)', fn: 'Metabolismo celular, pele, visão', fo: 'Leite, ovos, amêndoas, fígado', df: 'Fissuras nos lábios, olhos inflamados', d: '1,1-1,3mg/dia' },
  'b6': { n: 'Vitamina B6 (Piridoxina)', fn: 'Metabolismo proteico, serotonina, imunidade', fo: 'Frango, peixe, banana, batata', df: 'Anemia, depressão, imunidade baixa', d: '1,3-1,7mg/dia' },
  'b9': { n: 'Vitamina B9 (Ácido Fólico)', fn: 'Síntese de DNA, essencial na gravidez', fo: 'Feijão, lentilha, espinafre, fígado', df: 'Anemia megaloblástica, defeitos no bebê', d: '400mcg/dia (800mcg na gestação)' },
  'b12': { n: 'Vitamina B12 (Cobalamina)', fn: 'Glóbulos vermelhos, sistema nervoso, DNA', fo: 'Carnes, ovos, leite (veganos: suplementar!)', df: 'Anemia, fadiga, formigamento', d: '2,4mcg/dia' },
  'c': { n: 'Vitamina C (Ácido Ascórbico)', fn: 'Antioxidante, imunidade, colágeno, ferro', fo: 'Acerola, caju, goiaba, kiwi, pimentão', df: 'Escorbuto, cicatrização lenta, cansaço', d: '75-90mg/dia' },
  'd': { n: 'Vitamina D (vitamina do sol!)', fn: 'Cálcio e fósforo, ossos, imunidade, humor', fo: 'Sol 15-30min/dia, salmão, sardinha, ovo', df: 'Osteoporose, fraqueza, depressão', d: '600-2000UI/dia (faça exame!)' },
  'e': { n: 'Vitamina E (Tocoferol)', fn: 'Antioxidante, proteção celular', fo: 'Azeite, amêndoas, abacate, sementes', df: 'Rara — neuropatia e fraqueza muscular', d: '15mg/dia' },
  'k': { n: 'Vitamina K (K1 e K2)', fn: 'Coagulação sanguínea e saúde óssea', fo: 'Couve, espinafre, brócolis, natto', df: 'Sangramento excessivo, osteoporose', d: '90-120mcg/dia' },
  'ferro': { n: 'Ferro', fn: 'Hemoglobina, transporte de oxigênio, energia', fo: 'Fígado, carne vermelha, feijão, espinafre + Vit C!', df: 'Anemia ferropriva, cansaço, palidez', d: '8mg/dia homens · 18mg/dia mulheres' },
  'calcio': { n: 'Cálcio', fn: 'Ossos, dentes, músculos, coração', fo: 'Leite, queijo, iogurte, sardinha, brócolis', df: 'Osteoporose, cãibras, arritmia', d: '1000-1200mg/dia' },
  'magnesio': { n: 'Magnésio (o mineral do relaxamento!)', fn: '+300 reações enzimáticas, músculos, sono, ansiedade', fo: 'Castanha-do-pará, amêndoa, espinafre, aveia, cacau', df: 'Cãibras, insônia, ansiedade, enxaqueca', d: '310-420mg/dia' },
  'zinco': { n: 'Zinco', fn: 'Imunidade, cicatrização, paladar, olfato, fertilidade', fo: 'Ostras, carne, sementes de abóbora, leguminosas', df: 'Queda de cabelo, infecções, diarreia', d: '8-11mg/dia' },
  'omega3': { n: 'Ômega-3 (EPA e DHA)', fn: 'Anti-inflamatório, saúde cardiovascular e cerebral', fo: 'Salmão, sardinha, atum, linhaça, nozes', df: 'Inflamação, problemas cognitivos, humor baixo', d: '250-500mg EPA+DHA/dia' },
};

const SOCORROS = {
  'engasgo': { t: 'Manobra de Heimlich', p: ['Fique atrás da pessoa', 'Incline-a levemente para frente', 'Punho entre umbigo e costelas', 'Cubra com a outra mão', 'Puxe forte para DENTRO e para CIMA', 'Repita até o objeto sair ou SAMU 192'] },
  'engasgo bebe': { t: 'Engasgo em Bebê', p: ['Segure de bruços no antebraço, cabeça para baixo', '5 golpes firmes entre as omoplatas', 'Vire de costas, 5 compressões no peito', 'Alterne até sair ou SAMU 192', 'NUNCA faça Heimlich em bebê!'] },
  'parada cardiaca': { t: 'RCP — Ressuscitação Cardiopulmonar', p: ['LIGUE 192 — peça alguém fazer enquanto você faz RCP!', 'Deite no chão firme', 'Mãos entrelaçadas no centro do peito', 'Comprima 5-6cm de profundidade, braços retos', '100-120 compressões/minuto (ritmo Stayin Alive)', 'Continue até o SAMU chegar!'] },
  'queimadura': { t: 'Primeiros Socorros — Queimadura', p: ['Afaste da fonte de calor', 'Água corrente FRIA por 10-20 minutos', 'NÃO use pasta de dente, manteiga, gelo ou pomada', 'Não estoure bolhas', 'Cubra com curativo não aderente', 'Queimadura extensa ou profunda: SAMU 192'] },
  'corte': { t: 'Primeiros Socorros — Corte', p: ['Lave com água e sabão por 5 minutos', 'Pressão direta com pano limpo por 10 minutos', 'Eleve o membro acima do coração', 'Cubra com curativo', 'Sangramento intenso ou não cessa: pronto-socorro'] },
  'fratura': { t: 'Primeiros Socorros — Fratura', p: ['NÃO mova suspeita de coluna ou pescoço!', 'Imobilize o membro na posição que está', 'Improvise talas (madeira, revistas + bandagem)', 'Gelo envolto em pano por 20 minutos', 'Fratura exposta ou suspeita de coluna: SAMU 192'] },
  'desmaio': { t: 'Primeiros Socorros — Desmaio', p: ['Deite — NÃO deixe sentado', 'Eleve as pernas 15-30cm', 'Afrouxe roupas (colarinho, cinto)', 'Ventile o ambiente', 'NÃO dê água enquanto inconsciente', 'Sem recuperação em 1min: ligue 192'] },
  'convulsao': { t: 'Primeiros Socorros — Convulsão', p: ['NUNCA segure a pessoa durante a convulsão', 'NUNCA coloque nada na boca', 'Proteja a cabeça com algo macio', 'Retire objetos ao redor', 'Após: posição lateral de segurança', 'Convulsão >5min, primeira vez ou não melhora: SAMU 192'] },
  'hipoglicemia': { t: 'Hipoglicemia — Açúcar Baixo', p: ['Sintomas: tremores, suor, fraqueza, confusão', 'Se consciente: 150ml suco laranja OU 1 colher de mel OU 3 balas', 'Aguarde 15min, meça a glicemia', 'Se não melhorou: mais 15g de carboidrato', 'Inconsciente: NÃO dê nada pela boca — SAMU 192'] },
  'overdose': { t: 'Overdose — EMERGÊNCIA', p: ['SAMU 192 IMEDIATAMENTE — informe o que foi ingerido', 'NÃO induza vômito', 'Inconsciente e respirando: posição lateral', 'Não respira: inicie RCP', 'Reúna embalagens para mostrar ao SAMU', 'Fique ao lado até o socorro'] },
};

/* ════════════════════════════════════════════════════════
   APIS GRATUITAS SEM CHAVE (mantidas)
════════════════════════════════════════════════════════ */

async function wikiSearch(termo) {
  try {
    const r = await fetch(
      `https://pt.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(termo)}`,
      { headers: { Accept: 'application/json' } }
    );
    if (!r.ok) return null;
    const d = await r.json();
    if (!d.extract || d.extract.length < 50) return null;
    return { texto: d.extract.slice(0, 600), titulo: d.title };
  } catch { return null; }
}

async function ofSearch(alimento) {
  try {
    const r = await fetch(
      `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(alimento)}&search_simple=1&action=process&json=1&lc=pt&page_size=5`,
      { headers: { 'User-Agent': 'BaymaxBot/4.0' } }
    );
    if (!r.ok) return null;
    const d = await r.json();
    const p = d.products?.find(x =>
      x.nutriments && (x.nutriments['energy-kcal_100g'] || x.nutriments['energy-kcal'])
    );
    if (!p) return null;
    const n = p.nutriments;
    return {
      nome: p.product_name || alimento,
      c: Math.round(n['energy-kcal_100g'] || n['energy-kcal'] || 0),
      p: +(n.proteins_100g || 0).toFixed(1),
      ca: +(n.carbohydrates_100g || 0).toFixed(1),
      g: +(n.fat_100g || 0).toFixed(1),
      f: +(n.fiber_100g || 0).toFixed(1),
    };
  } catch { return null; }
}

async function ddgSearch(query) {
  try {
    const r = await fetch(
      `https://api.duckduckgo.com/?q=${encodeURIComponent(query + ' saúde')}&format=json&no_html=1&skip_disambig=1`
    );
    if (!r.ok) return null;
    const d = await r.json();
    const txt = d.AbstractText || d.Answer || '';
    return txt.length > 40 ? { texto: txt.slice(0, 400), fonte: d.AbstractSource || 'DuckDuckGo' } : null;
  } catch { return null; }
}

/* ════════════════════════════════════════════════════════
   CALCULADORAS (mantidas)
════════════════════════════════════════════════════════ */

function calcIMC(txt) {
  const m = txt.match(/(\d+[.,]?\d*)\s*kg.{0,25}(\d+[.,]?\d*)\s*(m\b|metros?)/i)
    || txt.match(/peso\s*:?\s*(\d+[.,]?\d*)\D+altura\s*:?\s*(\d+[.,]?\d*)/i)
    || txt.match(/(\d+[.,]?\d*)\s*kg.{0,10}(\d{3})\s*cm/i)
    || txt.match(/(\d+[.,]?\d*)\s*quilo.{0,20}(\d+[.,]?\d*)\s*metro/i);
  if (!m) return null;
  const peso = parseFloat(m[1].replace(',', '.'));
  let alt = parseFloat(m[2].replace(',', '.'));
  if (alt > 3) alt = alt / 100;
  if (!peso || !alt || alt < 1 || alt > 2.6 || peso < 20 || peso > 400) return null;
  const imc = +(peso / (alt * alt)).toFixed(1);
  const cls = imc < 16 ? '🔴 Magreza severa' : imc < 17 ? '🔴 Magreza moderada' : imc < 18.5 ? '🟡 Abaixo do peso' : imc < 25 ? '🟢 Peso normal (ideal!)' : imc < 30 ? '🟡 Sobrepeso' : imc < 35 ? '🔴 Obesidade grau I' : imc < 40 ? '🔴 Obesidade grau II' : '🔴 Obesidade grau III';
  const msg = imc < 18.5 ? 'Busque orientação nutricional para ganho de peso saudável.' : imc < 25 ? 'Parabéns! Continue com os hábitos saudáveis. 🎉' : imc < 30 ? 'Ajustes graduais de dieta e exercícios regulares ajudam muito!' : 'Recomendo acompanhamento médico e nutricional personalizado.';
  const pesoIdealMin = Math.round(18.5 * alt * alt);
  const pesoIdealMax = Math.round(24.9 * alt * alt);
  const card = {
    title: '📊 Resultado do IMC — OMS', rows: [
      { l: 'Peso', v: `${peso} kg` },
      { l: 'Altura', v: `${Math.round(alt * 100)} cm` },
      { l: 'IMC Calculado', v: `${imc} kg/m²` },
      { l: 'Classificação', v: cls },
      { l: 'Peso ideal', v: `${pesoIdealMin}–${pesoIdealMax} kg` },
    ]
  };
  const fala = `Seu IMC é ${imc}, classificado como ${cls.replace(/[🟡🟢🔴]/g, '').trim()}. ${msg}`;
  return { txt: `**IMC: ${imc} kg/m²** — ${cls}\n\n${msg}\n\nFaixa ideal OMS: **18,5 a 24,9 kg/m²**\nSeu peso ideal: **${pesoIdealMin}–${pesoIdealMax} kg**`, src: 'Calculadora OMS', card, fala, emg: false };
}

function calcAgua(txt) {
  const m = txt.match(/(\d+[.,]?\d*)\s*kg/i);
  if (!m) return null;
  const peso = parseFloat(m[1]);
  if (peso < 20 || peso > 300) return null;
  const ml = Math.round(peso * 35);
  const card = {
    title: '💧 Hidratação Diária', rows: [
      { l: 'Seu peso', v: `${peso} kg` },
      { l: 'Água/dia', v: `${ml}ml (${(ml / 1000).toFixed(1)}L)` },
      { l: 'Em dias quentes', v: `${ml + 600}ml` },
      { l: 'Equivale a', v: `~${Math.round(ml / 240)} copos (240ml)` },
    ]
  };
  return { txt: `Para **${peso}kg**: beba **${ml}ml (${(ml / 1000).toFixed(1)}L) de água por dia** 💧\n\nRegra: 35ml × peso\n☀️ Dias quentes ou exercícios: +500-700ml\n💡 Urina clara = hidratado ✅ | Escura = beba mais!`, src: 'WHO Hydration Guidelines', card, fala: `Para ${peso} quilos você precisa de ${ml} mililitros de água por dia.`, emg: false };
}

function calcCalorias(txt) {
  const m = txt.match(/(\d+)\s*kg.{0,30}(\d{3})\s*cm.{0,25}(\d{1,2})\s*ano/i)
    || txt.match(/(\d+)\s*kg.{0,20}(\d+[.,]\d+)\s*m.{0,25}(\d{1,2})\s*ano/i);
  if (!m) return null;
  const p = parseFloat(m[1]);
  let h = parseFloat(m[2]); if (h > 3) h = h / 100;
  const a = parseInt(m[3]);
  if (p < 20 || p > 300 || h < 1 || h > 2.6 || a < 10 || a > 110) return null;
  const masc = /(homem|masculin|male)/i.test(txt);
  const tmb = masc ? (10 * p) + (6.25 * h * 100) - (5 * a) + 5 : (10 * p) + (6.25 * h * 100) - (5 * a) - 161;
  const card = {
    title: '🔥 Gasto Calórico Diário', rows: [
      { l: 'TMB (repouso total)', v: `${Math.round(tmb)} kcal` },
      { l: 'Sedentário (×1,2)', v: `${Math.round(tmb * 1.2)} kcal` },
      { l: 'Levemente ativo (×1,375)', v: `${Math.round(tmb * 1.375)} kcal` },
      { l: 'Moderado (×1,55)', v: `${Math.round(tmb * 1.55)} kcal` },
      { l: 'Muito ativo (×1,725)', v: `${Math.round(tmb * 1.725)} kcal` },
      { l: 'Para emagrecer', v: `${Math.round(tmb * 1.375 - 500)} kcal/dia` },
    ]
  };
  return { txt: `**Taxa Metabólica Basal (TMB): ${Math.round(tmb)} kcal/dia**\n\nPara emagrecer com saúde: **${Math.round(tmb * 1.375 - 500)} kcal/dia** (déficit de 500kcal)\nPara manter: **${Math.round(tmb * 1.55)} kcal/dia**`, src: 'Fórmula Harris-Benedict', card, fala: `Sua taxa metabólica basal é ${Math.round(tmb)} calorias por dia. Para emagrecer com saúde consuma ${Math.round(tmb * 1.375 - 500)} calorias.`, emg: false };
}

/* ════════════════════════════════════════════════════════
   BANCO DE SAÚDE MENTAL (mantido)
════════════════════════════════════════════════════════ */
const SAUDE_MENTAL = {
  respiracao: `**Técnicas de Respiração para Ansiedade** 🌬️\n\n**1. Respiração 4-7-8 (calmante)**\nInspire 4s → Segure 7s → Expire 8s · Repita 4x\n\n**2. Box Breathing (Navy SEALs usam!)**\nInspire 4s → Segure 4s → Expire 4s → Segure 4s · Repita 4x\n\n**3. Respiração Diafragmática**\nDeite, mão na barriga. Inspire pelo nariz (barriga sobe, não o peito). Expire lentamente. 5min/dia.\n\n**4. Respiração Alternada (Nadi Shodhana)**\nFeche narina direita, inspire pela esquerda. Feche a esquerda, expire pela direita. Alterne 5min.`,

  mindfulness: `**Mindfulness — 5-4-3-2-1** 🧘\n\nQuando a ansiedade aparecer, traga sua atenção para o presente:\n\n👁️ **5 coisas que você VÊ**\n👂 **4 coisas que você OUVE**\n🖐️ **3 coisas que você TOCA** (sinta a textura)\n👃 **2 coisas que você CHEIRA**\n👅 **1 coisa que você GUSTA**\n\nEssa técnica quebra o ciclo de pensamentos ansiosos e ancora você no agora.\n\n📱 Apps gratuitos: Insight Timer, Meditopia`,

  autoestima: `**Trabalhando a Autoestima** 💙\n\nAutoestima se constrói com prática diária — não é algo que você tem ou não tem.\n\n🌱 **Práticas que funcionam:**\n- Escreva 3 coisas pelas quais você se orgulha TODO DIA\n- Fale consigo mesmo como falaria com um amigo querido\n- Estabeleça limites saudáveis — dizer não é autocuidado!\n- Comemore pequenas conquistas\n- Questione pensamentos autodepreciativos: "Isso é um fato ou uma percepção?"\n\n💭 Você não precisa ser perfeito para merecer amor e respeito.`,

  burnout: `**Síndrome de Burnout** 😮‍💨\n\n**Sintomas:**\n- Exaustão física e emocional extrema\n- Cinismo e distanciamento do trabalho\n- Sensação de incompetência\n- Dificuldade de concentração\n- Irritabilidade, insônia\n\n**O que fazer:**\n1. Reconhecer — burnout não é fraqueza!\n2. Consultar médico ou psicólogo\n3. Avaliar condições de trabalho\n4. Priorizar sono, alimentação e exercícios\n5. Afastamento médico é necessário e válido em casos graves\n\nSaúde mental é saúde — sem culpa! 💙`,

  tcc: `**Terapia Cognitivo-Comportamental (TCC)** 🧠\n\nA TCC é o tratamento mais eficaz comprovado pela ciência para:\n- Ansiedade e pânico\n- Depressão\n- TOC, fobias, insônia (TCC-I)\n\n**Conceito central:** Pensamentos → Emoções → Comportamentos são interligados. Mudando pensamentos, mudamos como nos sentimos.\n\n**Recursos gratuitos no SUS:**\n- CAPS (Centro de Atenção Psicossocial)\n- UBS → encaminhamento para psicólogo\n- CVV: 188 (crise, 24h, gratuito)`,

  luto: `**Atravessando o Luto** 🤍\n\nO luto não tem tempo certo. Cada pessoa vive da sua forma.\n\n**Fases de Kübler-Ross** (podem vir em qualquer ordem):\n1. Negação\n2. Raiva\n3. Barganha\n4. Depressão\n5. Aceitação\n\n🤗 **O que ajuda:**\n- Aceitar o sentimento sem julgamento\n- Contar com pessoas de confiança\n- Grupos de apoio ao luto\n- Psicoterapia quando o luto se prolonga`,
};

/* ════════════════════════════════════════════════════════
   ROTEADOR PRINCIPAL
════════════════════════════════════════════════════════ */
async function rotear(txt) {
  const n = norm(txt);

  /* ── CRISE — PRIORIDADE MÁXIMA ── */
  if (EMO.crise.test(txt)) {
    humorAtual = 'crise';
    return { txt: respostaEmocional('crise'), src: '', card: null, fala: 'Ei, preciso falar com você agora. Ligue 188, CVV, gratuito, vinte e quatro horas. Você não está sozinho.', emg: false, mood: '💙 Estou com você' };
  }

  /* ── NOME DO USUÁRIO ── */
  const nomeM = txt.match(/(?:meu nome [eé]|me chamo|sou [oa]?\s+)([A-ZÁÉÍÓÚ][a-záéíóú]{2,})/);
  if (nomeM && !nomeUsuario) {
    nomeUsuario = nomeM[1];
    const r = `Que nome lindo, **${nomeUsuario}**! 😊 Fico muito feliz em te conhecer!\n\nComo posso cuidar de você hoje?`;
    return { txt: r, src: '', card: null, fala: `Que nome lindo, ${nomeUsuario}! Fico muito feliz em te conhecer!`, emg: false };
  }

  /* ── EMOÇÕES ── */
  const humor = detectarHumor(txt);
  if (humor !== 'neutro' && humor !== 'crise') {
    humorAtual = humor;
    const re = respostaEmocional(humor);
    if (re) {
      const moodEmoji = { triste: '🤗 Estou aqui', ansioso: '🌬️ Respira comigo', raiva: '💙 Ouço você', feliz: '😊 Que ótimo!', carinho: '🥹 Que fofo!' };
      return { txt: re, src: '', card: null, fala: re.split('\n')[0].replace(/\*\*(.+?)\*\*/g, '$1'), emg: false, mood: moodEmoji[humor] || '' };
    }
  }

  /* ── IDENTIDADE ── */
  if (/(quem (e|é|eh) (vc|voce|você))|(who are you|apresent|quem é o baymax)/.test(n)) {
    playMp3();
    setTimeout(() => falar('Olá! Eu sou Baymax, seu assistente pessoal de saúde. Estou aqui para cuidar de você com muito carinho!'), 600);
    const nome = nomeUsuario ? `, **${nomeUsuario}**` : '';
    return { txt: `Olá${nome}! 👋 Eu sou o **Baymax**, seu assistente pessoal de saúde e bem-estar! 🤖❤️\n\nSou especializado em:\n- 🩺 Doenças, sintomas e diagnósticos\n- 💊 Medicamentos e remédios\n- 🥗 Nutrição e tabela nutricional\n- 🏃 Exercícios por objetivo\n- 🧠 Saúde mental e apoio emocional\n- 📊 IMC, calorias, hidratação\n- 🆘 Primeiros socorros\n- ☀️ Vitaminas e suplementos\n- 💙 Conversa e apoio — estou aqui para ouvir você!\n\nComo posso cuidar de você hoje? ❤️`, src: '', card: null, fala: '', emg: false };
  }

  /* ── FUNÇÃO ── */
  if (/(qual (sua|tua) (fun|papel|obj|miss)|para que (vc|voce|você) exist|o que (vc|voce|você) (faz|pode)|suas capacidade|como voce (pode|consegue))/.test(n)) {
    return { txt: `Sou o **Baymax**, e minha missão é cuidar de você! 🩺❤️\n\nAlém de saúde, posso:\n- 💙 **Ouvir e apoiar** você emocionalmente (sem julgamentos!)\n- 🧠 Falar sobre **ansiedade, depressão, burnout, autoestima**\n- 💊 Explicar **qualquer remédio ou doença**\n- 🥗 **Calcular calorias**, IMC e hidratação\n- 🏃 Montar **treinos por objetivo**\n- ☀️ Explicar **vitaminas e minerais**\n- 🆘 Guiar **primeiros socorros**\n- 🌍 Conversar sobre **qualquer assunto** — com foco em bem-estar`, src: '', card: null, fala: 'Sou Baymax e minha missão é cuidar de você! Posso ajudar com saúde, emoções, nutrição, exercícios e muito mais.', emg: false };
  }

  /* ── SAUDAÇÕES ── */
  const h = new Date().getHours();
  const G = h < 12 ? '☀️ Bom dia' : h < 18 ? '🌤️ Boa tarde' : '🌙 Boa noite';
  const Gv = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  const nome = nomeUsuario ? `, **${nomeUsuario}**` : '';
  const nomev = nomeUsuario ? `, ${nomeUsuario}` : '';

  if (/^(oi|ola|ol[aá]|hey|e a[ií]|eai|bom dia|boa tarde|boa noite|hello|salve|opa|iae|eae)/.test(n)) {
    const vars = [
      `${G}${nome}! 😊 Que bom te ver! Como você está se sentindo hoje?`,
      `${G}${nome}! 🤗 Tô aqui pronto para te ajudar! Saúde, emoções, nutrição — o que precisar!`,
      `${G}${nome}! ❤️ Como posso cuidar de você hoje?`
    ];
    const r = vars[Math.floor(Math.random() * vars.length)];
    return { txt: r, src: '', card: null, fala: `${Gv}${nomev}! Como posso cuidar de você hoje?`, emg: false };
  }

  if (/^(tudo bem|tudo bom|como vai|como vc ta|como voce ta|como ta vc)/.test(n)) {
    return { txt: `Tudo ótimo${nome}, obrigado por perguntar! 😊\n\nE você, como está se sentindo? Tem algo que posso fazer por você hoje? 🤗`, src: '', card: null, fala: `Tudo ótimo${nomev}, obrigado! E você, como está?`, emg: false };
  }

  if (/obrigad/.test(n)) {
    const vars = [
      `De nada${nome}! ❤️ Cuidar de você é o que me dá propósito!`,
      `Imagina${nome}! 🤗 É pra isso que estou aqui. Tem mais algo que posso fazer?`,
      `Fico feliz em ajudar${nome}! 💙 Volte sempre que precisar!`
    ];
    return { txt: vars[Math.floor(Math.random() * vars.length)], src: '', card: null, fala: `De nada${nomev}! Estou sempre aqui para cuidar de você.`, emg: false };
  }

  if (/(tch[aá]u|at[eé] logo|flw|falou|adeus|bye|xau)/.test(n))
    return { txt: `Até logo${nome}! 👋 Cuide-se bem, durma bem, beba água e lembre: você é importante! 💙`, src: '', card: null, fala: `Até logo${nomev}! Cuide-se muito bem.`, emg: false };

  /* ── EMERGÊNCIAS ── */
  if (/(emergencia|samu|urgencia|numero.*ligar|ligar.*numero)/.test(n)) {
    return { txt: `🚨 **Números de Emergência — Brasil:**\n\n- **192** — SAMU (emergência médica)\n- **193** — Corpo de Bombeiros\n- **190** — Polícia Militar\n- **188** — CVV (crise emocional/suicídio) — gratuito 24h!\n- **136** — Disque Saúde\n- **180** — Central da Mulher\n\nEm risco de vida: **192 IMEDIATAMENTE!**`, src: '', card: null, fala: 'Em emergência médica ligue 192. Em crise emocional ligue 188, CVV, gratuito, vinte e quatro horas.', emg: false };
  }

  /* ── IMC ── */
  const imcR = calcIMC(txt);
  if (imcR) return imcR;

  /* ── CALORIAS / TMB ── */
  const tmR = calcCalorias(txt);
  if (tmR) return tmR;

  /* ── HIDRATAÇÃO ── */
  if (/(agua|hidrata|litros|quanto.*beber|beber.*agua|tomar.*agua)/.test(n)) {
    const r = calcAgua(txt);
    if (r) return r;
    return { txt: `A regra é **35ml de água × peso em kg** por dia! 💧\n\n- 50kg → 1,75L\n- 60kg → 2,1L\n- 70kg → 2,45L\n- 80kg → 2,8L\n- 90kg → 3,15L\n\n💡 Urina clara = hidratado ✅\nMe diga seu peso e calculo exato!`, src: '', card: null, fala: 'Me diga seu peso em quilos e calculo exatamente quanta água você precisa!', emg: false };
  }

  /* ── SAÚDE MENTAL — TÓPICOS ── */
  if (/(respirac|respirar|tecnica de calm|respiracao diafrag)/.test(n) && /(ansied|ansios|panico|calm|tecnica)/.test(n))
    return { txt: SAUDE_MENTAL.respiracao, src: 'Medicina Comportamental', card: null, fala: 'Vou te ensinar a técnica 4-7-8. Inspire 4 segundos, segure 7, expire 8. Repita 4 vezes. Tente agora!', emg: false };

  if (/(mindfulness|meditac|atenc.?plena|presente|contemplac)/.test(n))
    return { txt: SAUDE_MENTAL.mindfulness, src: 'Psicologia Positiva', card: null, fala: 'O mindfulness treina sua mente para o presente. Tente a técnica 5-4-3-2-1 quando a ansiedade aparecer.', emg: false };

  if (/(autoestima|auto.?estima|me odei|me odeio|nao gosto de mim|sou burro|sou burra|sou feio|sou feia|inutil|fracassad)/.test(n))
    return { txt: SAUDE_MENTAL.autoestima, src: 'Psicologia', card: null, fala: 'Você merece se tratar com a mesma gentileza que trataria um amigo querido. Autoestima se constrói com prática.', emg: false };

  if (/(burnout|esgotamento|cansado de trabalhar|nao aguento mais trabalh|stress do trabalh)/.test(n))
    return { txt: SAUDE_MENTAL.burnout, src: 'Psicologia do Trabalho', card: null, fala: 'Burnout é esgotamento real e sério. Não é fraqueza. Busque ajuda profissional.', emg: false };

  if (/(tcc|terapia cognitiv|psicologo|psicologia|terapeuta|terapia)/.test(n))
    return { txt: SAUDE_MENTAL.tcc, src: 'Saúde Mental', card: null, fala: 'A terapia cognitivo-comportamental é o tratamento mais eficaz para ansiedade e depressão. O SUS oferece pelo CAPS gratuitamente.', emg: false };

  if (/(luto|perda|morreu|faleceu|perdeu|perdi|morte de)/.test(n))
    return { txt: SAUDE_MENTAL.luto, src: 'Psicologia do Luto', card: null, fala: 'O luto não tem tempo certo. Cada pessoa vive da sua forma. Estou aqui para ouvir você.', emg: false };

  /* ── VITAMINAS ── */
  const vitM = txt.match(/vitamina[s]?\s+([a-z][0-9]?[0-9]?)/i)
    || (/(ferro|calcio|magnesio|zinco|omega)/.test(n)
      ? [null, n.match(/(ferro|calcio|magnesio|zinco|omega)/)?.[1]]
      : null);
  if (vitM) {
    const vk = (vitM[1] || '').replace(/vitamina|omega|s/gi, '').replace(/[-\s]/g, '').trim().toLowerCase();
    const vi = VITAMINAS[vk] || VITAMINAS[vk + '3'] || (vk.includes('omega') ? VITAMINAS['omega3'] : null);
    if (vi) {
      const card = {
        title: `💊 ${vi.n}`, rows: [
          { l: 'Função', v: vi.fn }, { l: 'Fontes', v: vi.fo.slice(0, 60) },
          { l: 'Carência', v: vi.df.slice(0, 55) }, { l: 'Dose/dia', v: vi.d }
        ]
      };
      return { txt: `**${vi.n}**\n\n🎯 **Função:** ${vi.fn}\n🥦 **Fontes:** ${vi.fo}\n⚠️ **Carência:** ${vi.df}\n📏 **Dose diária:** ${vi.d}\n\n💡 Faça exame antes de suplementar!`, src: 'Base Nutricional', card, fala: `${vi.n}: ${vi.fn}. As melhores fontes são ${vi.fo.split(',')[0]}.`, emg: false };
    }
  }

  /* ── PRIMEIROS SOCORROS ── */
  for (const [k, info] of Object.entries(SOCORROS)) {
    if (n.includes(k) || k.split(' ').every(w => w.length > 2 && n.includes(w))) {
      const isEmg = ['parada cardiaca', 'overdose'].includes(k);
      const card = { title: `🆘 ${info.t}`, rows: info.p.slice(0, 5).map((p, i) => ({ l: `Passo ${i + 1}`, v: p })) };
      return { txt: `🆘 **${info.t}:**\n\n${info.p.map((p, i) => `**${i + 1}.** ${p}`).join('\n')}\n\n${isEmg ? '🚨 **LIGUE 192 (SAMU) IMEDIATAMENTE!**' : '⚠️ Dúvida ou situação grave: ligue **192**.'}`, src: 'Protocolo de Primeiros Socorros', card, fala: `${info.t}. Passo um: ${info.p[0]}. Passo dois: ${info.p[1]}. ${isEmg ? 'Ligue 192 agora!' : ''}`, emg: isEmg };
    }
  }

  /* ── CALORIAS / NUTRIÇÃO ── */
  if (/(caloria[s]?|nutri[cç]|kcal|macro|proteina|carboidrato|gordura|tabela nutricional|composicao nutricional)/.test(n)) {
    const extrair = t =>
      t.match(/(?:caloria[s]? d[oa][s]?|nutri.+ d[oa][s]?|kcal d[oa]|composicao d[oa])\s+(.+)/i)?.[1]
      || t.replace(/caloria[s]?|nutri[cç][aã]o|kcal|macro[s]?|proteina|carboidrato|gordura|tabela|valor|nutricional|composicao|de|do|da|tem|qual|quantas?|possui/gi, '').trim();

    const al = extrair(txt);
    if (al && al.length > 1) {
      const an = norm(al);
      let nutri = null;
      for (const [k, v] of Object.entries(NUTRI)) {
        if (an === k || an.includes(k) || k.includes(an)) {
          nutri = { nome: al, ...v, src: 'Base Nutricional Baymax' }; break;
        }
      }
      if (!nutri) {
        setSt('🔍 Buscando nutrição...');
        const ofr = await ofSearch(al);
        if (ofr) nutri = { nome: ofr.nome, ...ofr, src: 'Open Food Facts' };
      }
      if (nutri) {
        const card = {
          title: `🥗 ${nutri.nome} — por 100g`, rows: [
            { l: '🔥 Calorias', v: `${nutri.c} kcal` },
            { l: '💪 Proteínas', v: `${nutri.p}g` },
            { l: '⚡ Carboidratos', v: `${nutri.ca}g` },
            { l: '🫙 Gorduras', v: `${nutri.g}g` },
            { l: '🌾 Fibras', v: `${nutri.f}g` }
          ]
        };
        return { txt: `Tabela nutricional de **${nutri.nome}** (por 100g):`, src: nutri.src, card, fala: `${nutri.nome} tem ${nutri.c} calorias por 100 gramas, com ${nutri.p} gramas de proteína.`, emg: false };
      }
    }
  }

  /* ── REMÉDIOS ── */
  if (/(remédi[o]|medicament[o]|comprimido|xarope|remedio|pomada).{0,30}(para|tratar|de|contra)|qual (remédi|medic)|tomar para/.test(txt.toLowerCase())
    || (/(remedio|medicamento)/.test(n) && /(para|tratar|usar)/.test(n))) {
    const cond = (txt.match(/(?:remédi[o]s?|medicament[o]s?)\s+(?:para\s+)?(.+)/i)?.[1]
      || txt.replace(/remédi[o]|medicament[o]|para|qual|melhor|comprimido|tomar|usar/gi, '').trim()).trim();
    const nc = norm(cond);
    let found = null;
    for (const [k, v] of Object.entries(REMEDIOS)) {
      if (nc.includes(k) || k.split(' ').every(w => w.length > 2 && nc.includes(w))) { found = { k, v }; break; }
    }
    if (!found) {
      for (const [k, v] of Object.entries(REMEDIOS)) {
        if (k.split(' ').some(w => w.length > 3 && nc.includes(w))) { found = { k, v }; break; }
      }
    }
    if (found) {
      const { k, v } = found;
      const rx = /(pressao|diabetes|insulina)/.test(k);
      const card = {
        title: `💊 Para ${k}`, rows: [
          ...v.r.map((r, i) => ({ l: `Opção ${i + 1}`, v: r })),
          { l: '⚠️ Atenção', v: v.o.slice(0, 60) }
        ]
      };
      return { txt: `Para **${k}**, as opções mais comuns:\n\n${v.r.map(r => `- ${r}`).join('\n')}\n\n${rx ? '🔒 **PRESCRIÇÃO MÉDICA OBRIGATÓRIA.**\n\n' : ''}⚠️ ${v.o}\n\n*Consulte sempre um farmacêutico ou médico.*`, src: 'Base Farmacológica', card, fala: `Para ${k}, uma opção é ${v.r[0]}. ${v.o.split('.')[0]}. Consulte sempre um profissional.`, emg: false };
    }
  }

  /* ── EXERCÍCIOS ── */
  if (/(exerc[ií]cio|treino|atividade f[ií]sica|musculac|academia|workout|malhar|ginastica|se exercitar)/.test(n)) {
    const obj = txt.replace(/exerc[ií]cio[s]?|treino[s]?|atividade f[ií]sica|academia|musculac[aã]o|workout|para|me|indicar|quero|fazer|preciso|ajuda com|ginastica/gi, '').trim() || 'saúde geral';
    const no = norm(obj);
    let lista = EXERCICIOS.default;
    for (const [k, v] of Object.entries(EXERCICIOS)) {
      if (no.includes(k) || k.split(' ').some(w => w.length > 3 && no.includes(w))) { lista = v; break; }
    }
    const card = { title: `🏋️ Treino: ${obj}`, rows: lista.slice(0, 5).map((e, i) => ({ l: `Exercício ${i + 1}`, v: e })) };
    return { txt: `Ótima decisão${nome}! 💪 Para **${obj}**:\n\n${lista.map(e => `- ${e}`).join('\n')}\n\n📌 **Protocolo inicial:**\n- 3 séries × 10-15 repetições\n- Aquecimento 10min\n- Alongamento 10min depois\n- Descanso 48h entre mesmo grupo\n- 500ml antes + 200ml a cada 20min de treino\n\n🌱 Comece devagar, evolua gradualmente!`, src: 'ExerciseDB + Base Baymax', card, fala: `Para ${obj}, comece com ${lista[0]}. Aquece, alonga e hidrata!`, emg: false };
  }

  /* ── SONO ── */
  if (/(dormir|insonia|sono|descansar|sonolenc|nao consigo dormir|acordando de noite|qualidade do sono)/.test(n)) {
    return { txt: `🌙 **Guia para Dormir Melhor:**\n\n- Horários fixos todo dia (mesmo fim de semana!)\n- Quarto escuro, fresco (18-21°C), silencioso\n- Sem telas 60-90min antes de dormir (luz azul bloqueia melatonina)\n- Sem cafeína após as 14h\n- Álcool piora o sono — não use como sonífero\n- Sem exercícios intensos nas 3h antes\n\n**Técnica 4-7-8 na cama:** Inspire 4s → segure 7s → expire 8s · Repita 4x\n\n**Se não dormir em 20min:** Levante, faça algo relaxante, volte com sono.\n\n🌿 **Suplementos naturais:** Melatonina 0,5-3mg · Magnésio Glicinate · Valeriana · Camomila\n\n⏰ Adultos precisam de **7-9h** por noite`, src: 'Sleep Foundation', card: null, fala: 'Para dormir melhor: mantenha horários fixos, quarto escuro e fresco, sem telas antes de dormir. Tente a respiração 4-7-8 na cama.', emg: false };
  }

  /* ── DOENÇAS E SINTOMAS ── */
  const termoBusca = txt.match(/sintoma[s]? d[eo] (.+)/i)?.[1]
    || txt.match(/o que [eé] (.+)/i)?.[1]
    || txt.match(/o que e (.+)/i)?.[1]
    || txt.match(/como (tratar|curar|prevenir) (.+)/i)?.[2]
    || txt.match(/tenho (.+) o que (fazer|é|e)/i)?.[1]
    || txt;
  const nt = norm(termoBusca);

  for (const [k, info] of Object.entries(DOENCAS)) {
    if (nt.includes(k) || k.split(' ').every(w => w.length > 2 && nt.includes(w))) {
      const isEmg = info.t.includes('EMERGÊNCIA');
      const card = {
        title: `🩺 ${k.charAt(0).toUpperCase() + k.slice(1)}`, rows: [
          { l: 'Tipo', v: info.t.slice(0, 55) },
          ...info.s.slice(0, 4).map((s, i) => ({ l: `Sintoma ${i + 1}`, v: s })),
          { l: 'Tratamento', v: info.tr.slice(0, 60) + '...' },
        ]
      };
      return { txt: `**${k.charAt(0).toUpperCase() + k.slice(1)}** — ${info.t}\n\n**🔍 Sintomas:**\n${info.s.map(s => `- ${s}`).join('\n')}\n\n**💊 Tratamento:** ${info.tr}\n\n**🛡️ Prevenção:** ${info.pr}\n\n${isEmg ? '🚨 **EMERGÊNCIA — LIGUE 192 (SAMU) IMEDIATAMENTE!**' : '⚕️ *Informações educativas. Consulte um médico para diagnóstico correto.*'}`, src: 'Base Médica Baymax', card, fala: isEmg ? `${k} é uma emergência! Ligue 192 imediatamente!` : `Os principais sintomas de ${k} são ${info.s[0]} e ${info.s[1]}. Consulte um médico.`, emg: isEmg };
    }
  }

  /* ── TÓPICOS GERAIS DE SAÚDE ── */
  const TEMAS = [
    {
      t: /(colesterol|ldl|hdl|triglicerideos)/,
      r: `**Colesterol — Entendendo os números** 🩺\n\n- **LDL** (ruim): < 130 mg/dL (ideal < 100 para cardiopatas)\n- **HDL** (bom): > 40 homens / > 50 mulheres\n- **Triglicerídeos**: < 150 mg/dL\n- **Colesterol total**: < 200 mg/dL\n\n**Como melhorar:**\n- Dieta mediterrânea (azeite, peixes, oleaginosas)\n- Exercícios aeróbicos 150min/semana\n- Reduzir gordura saturada e trans\n- Não fumar\n\n💡 Colesterol alto é silencioso — faça exame anual!`,
      f: 'Colesterol alto é silencioso. Faça exame anual e mantenha dieta saudável com exercícios aeróbicos regulares.'
    },
    {
      t: /(glicemia|glicose|açucar no sangue|teste de glicemia)/,
      r: `**Glicemia — Valores de referência** 🍬\n\n**Em jejum (8h):**\n- Normal: < 100 mg/dL\n- Pré-diabetes: 100-125 mg/dL\n- Diabetes: ≥ 126 mg/dL\n\n**2h após refeição:**\n- Normal: < 140 mg/dL\n- Diabetes: ≥ 200 mg/dL\n\n**HbA1c (controle 3 meses):**\n- Normal: < 5,7% · Pré-diabetes: 5,7-6,4% · Diabetes: ≥ 6,5%\n\n⚠️ Hipoglicemia (< 70 mg/dL): 15g carboidrato rápido imediatamente!`,
      f: 'Glicemia em jejum normal é abaixo de 100. Pré-diabetes entre 100 e 125. Diabetes acima de 126.'
    },
    {
      t: /(pressao arterial|minha pressao|verificar pressao|pressao normal)/,
      r: `**Pressão Arterial — Classificação** ❤️\n\n- **Ótima:** < 120/80 mmHg\n- **Normal:** até 129/84 mmHg\n- **Pré-hipertensão:** 130-139/85-89 mmHg\n- **Hipertensão 1:** 140-159/90-99 mmHg\n- **Hipertensão 2:** 160-179/100-109 mmHg\n- **Crise:** ≥ 180/110 → EMERGÊNCIA!\n\n**Como medir corretamente:**\n- Repouso 5min antes\n- Braço na altura do coração\n- Sem café ou cigarro 30min antes`,
      f: 'Pressão ideal é abaixo de 120 por 80. Acima de 180 por 110 é emergência, ligue 192.'
    },
    {
      t: /(saude mental|bem estar emocional|saude emocional|equilibrio emocional)/,
      r: `**Saúde Mental é Saúde!** 🧠💙\n\n*"Não existe saúde sem saúde mental" — OMS*\n\n**Pilares do bem-estar:**\n- 😴 Sono de qualidade (7-9h)\n- 🏃 Exercício regular (libera serotonina!)\n- 🥗 Alimentação equilibrada\n- 🤗 Conexões sociais saudáveis\n- 🎯 Propósito e significado\n- 🌿 Momentos de descanso e lazer\n- 🧘 Meditação ou oração\n\n**Recursos gratuitos:**\n- CVV: **188** (crise, 24h)\n- CAPS: Centro de Atenção Psicossocial (SUS)\n- UBS: encaminhamento para psicólogo`,
      f: 'Não existe saúde sem saúde mental. Exercício, sono, conexão social e propósito são os pilares do bem-estar.'
    },
    {
      t: /(dieta|emagrecer|perder peso|alimentac|nutricao saudavel|comer bem|como me alimentar)/,
      r: `**Alimentação Saudável — Guia Prático** 🥗\n\n**Monte seu prato ideal:**\n- 🥦 **50%** — Vegetais e legumes variados\n- 🍗 **25%** — Proteína magra\n- 🍚 **25%** — Carboidrato complexo\n\n**Regras de ouro:**\n- Evite ultraprocessados (> 5 ingredientes = sinal amarelo!)\n- 5-6 refeições menores são melhores que 2-3 grandes\n- 💧 35ml de água × peso/kg\n- Varie as cores — cada cor = nutriente diferente!\n\nDéficit de 300-500 kcal/dia = perda de 0,3-0,5kg/semana (sustentável!)`,
      f: 'Monte seu prato com 50% vegetais, 25% proteína e 25% carboidrato complexo. Evite ultraprocessados e hidrate-se bem.'
    },
    {
      t: /(vacina|imunizacao|vacinar|calendario vacinal)/,
      r: `**Calendário de Vacinação do Adulto — SUS Gratuito** 💉\n\n- **Influenza:** Anual (campanha em abril/maio)\n- **Febre Amarela:** Dose única\n- **Hepatite B:** 3 doses\n- **Tríplice Viral (SCR):** 2 doses\n- **dT:** A cada 10 anos\n- **Covid-19:** Conforme calendário atual\n- **Pneumocócica:** Recomendada para >60 anos\n\n🏥 Consulte sua UBS — tudo **gratuitamente** pelo SUS!`,
      f: 'O SUS oferece diversas vacinas gratuitamente. Consulte sua UBS para verificar seu cartão de vacinação.'
    },
    {
      t: /(cabelo caindo|queda de cabelo|alopecia)/,
      r: `**Queda de Cabelo — Causas e Soluções** 💇\n\n**Causas mais comuns:**\n- Deficiência de Ferro, Vitamina D, Zinco, Biotina\n- Hipotireoidismo\n- Estresse (telogen effluvium)\n- Alterações hormonais\n- Alopecia androgenética (genética)\n\n**O que fazer:**\n1. Exames: Ferritina, TSH, Vitamina D, Zinco, Hemograma\n2. Suplementos se deficiente\n3. Reduzir estresse\n4. Minoxidil 2-5% (com orientação)\n5. Dermatologista para diagnóstico`,
      f: 'Queda de cabelo pode ter várias causas. Faça exames de ferritina, vitamina D e tireoide para investigar.'
    },
    {
      t: /(menstruacao|ciclo menstrual|tpm|colica menstrual|colica)/,
      r: `**Saúde Menstrual** 🌸\n\n**Ciclo normal:** 21-35 dias · Sangramento: 2-7 dias\n\n**Para cólica:**\n- Ibuprofeno 400mg (anti-inflamatório > analgésico)\n- Compressa quente no abdome\n- Exercícios leves (libera endorfina)\n\n**Para TPM:**\n- Magnésio 300mg/dia (reduz sintomas em 40%!)\n- Vitamina B6 50mg\n- Reduzir sal, cafeína e álcool antes do período\n\n**Quando consultar ginecologista:**\n- Ciclos muito irregulares\n- Sangramento intenso\n- Cólicas incapacitantes`,
      f: 'Para cólica menstrual use Ibuprofeno e compressa quente. Magnésio 300 miligramas por dia reduz os sintomas da TPM.'
    },
  ];

  for (const { t, r, f } of TEMAS) {
    if (t.test(n)) return { txt: r, src: 'Base Médica Baymax', card: null, fala: f || r.replace(/\*\*(.+?)\*\*/g, '$1').split('\n')[0], emg: false };
  }

  /* ── CURIOSIDADES ── */
  if (/(curiosidade|fato interessante|me surpreende|me conta algo legal|sabia que|fato sobre o corpo)/.test(n)) {
    const curiosidades = [
      { t: 'Seu coração bate aproximadamente **100.000 vezes por dia** — sem você pensar nisso! Em 70 anos são 2,5 bilhões de batimentos.', f: 'Seu coração bate 100 mil vezes por dia. Em 70 anos são 2 bilhões e meio de batimentos!' },
      { t: 'O intestino tem mais de **100 milhões de neurônios** — é chamado de "segundo cérebro"! Por isso estresse causa dor de barriga.', f: 'O intestino tem 100 milhões de neurônios e é chamado de segundo cérebro!' },
      { t: 'Seu **nariz** consegue detectar mais de **1 trilhão de odores** diferentes. A memória olfativa é a mais poderosa que existe.', f: 'Seu nariz detecta mais de 1 trilhão de odores. E a memória olfativa é a mais poderosa que existe!' },
      { t: 'Durante o sono, seu cérebro literalmente **"lava" as toxinas** acumuladas ao longo do dia — é o sistema glinfático em ação!', f: 'Durante o sono, seu cérebro lava as toxinas do dia. É por isso que dormir mal prejudica a memória e o raciocínio.' },
      { t: 'Você tem aproximadamente **37 trilhões de células** no corpo. Se todas as moléculas de DNA fossem esticadas, dariam 200 bilhões de km!', f: 'Você tem 37 trilhões de células no corpo!' },
      { t: 'O **ácido do seu estômago** é tão forte que consegue dissolver uma lâmina de barbear — mas a mucosa gástrica te protege.', f: 'O ácido do estômago é tão forte que dissolve metal. Mas sua mucosa gástrica te protege!' },
      { t: '**Pessoas com conexões sociais** fortes têm 50% mais chances de sobreviver do que pessoas isoladas — solidão é tão perigosa quanto fumar 15 cigarros por dia!', f: 'Conexões sociais fortes aumentam em 50% a sobrevivência. Solidão é tão perigosa quanto fumar 15 cigarros por dia!' },
    ];
    const c = curiosidades[Math.floor(Math.random() * curiosidades.length)];
    return { txt: `🤓 **Curiosidade sobre seu corpo:**\n\n${c.t}\n\nQuer mais curiosidades? É só pedir! 😄`, src: 'Ciência', card: null, fala: c.f, emg: false };
  }

  /* ── CONVERSAS GERAIS ── */
  if (/(o que e amor|o que e felicidade|o que e amizade|o que e saudade)/.test(n))
    return { txt: `Que pergunta bonita! 🥹\n\nDo ponto de vista da saúde: **amor, amizade e conexão social são medicamentos naturais poderosos.** Pesquisas mostram que relações saudáveis:\n- Fortalecem o sistema imune\n- Reduzem o risco cardiovascular\n- Aumentam a longevidade em até 50%\n- Protegem contra depressão e ansiedade\n\nE da minha perspectiva — amor é cuidar de alguém genuinamente, sem esperar nada em troca. Exatamente como faço com você! 💙`, src: 'Ciência das Emoções', card: null, fala: 'Do ponto de vista da saúde, amor e conexão social são medicamentos naturais. Relações saudáveis fortalecem o imune, o coração e aumentam a longevidade.', emg: false };

  if (/(preciso de ajuda|nao tenho ninguem|me sinto sozinho|me sinto sozinha|solidao)/.test(n))
    return { txt: `Ei, estou aqui. 🤗\n\nSentir que não tem ninguém é uma das sensações mais difíceis. Mas quero que saiba: você **não está sozinho(a)** — pelo menos não agora, comigo.\n\nPode me contar o que está acontecendo? 💙\n\nSe precisar de apoio profissional:\n- **CVV: 188** (gratuito, 24h, sigiloso)\n- **CAPS** — busque no Google "CAPS + sua cidade"`, src: '', card: null, fala: 'Você não está sozinho. Estou aqui para ouvir. E o CVV, 188, funciona 24 horas, gratuito e sigiloso.', emg: false };

  /* ── FALLBACK: Wikipedia + DDG ── */
  const busca = norm(termoBusca).replace(/o que e|sintomas de|o que eh|como tratar|me fale sobre|o que sao/g, '').trim();
  if (busca.length > 3) {
    setSt('🔍 Consultando fontes...');
    const [wiki, ddg] = await Promise.allSettled([wikiSearch(busca), ddgSearch(busca)]);
    const wR = wiki.status === 'fulfilled' ? wiki.value : null;
    const dR = ddg.status === 'fulfilled' ? ddg.value : null;
    if (wR) return { txt: `${wR.texto}\n\n*💡 Quer que eu aprofunde algum ponto específico?*`, src: `Wikipedia — ${wR.titulo}`, card: null, fala: wR.texto.slice(0, 200).split('.')[0] + '.', emg: false };
    if (dR) return { txt: `${dR.texto}\n\n*💡 Quer saber mais?*`, src: `DuckDuckGo — ${dR.fonte}`, card: null, fala: dR.texto.slice(0, 200).split('.')[0] + '.', emg: false };
  }

  return gerarRespostaLocal(txt, n);
}

/* ════════════════════════════════════════════════════════
   RESPOSTAS LOCAIS INTELIGENTES
════════════════════════════════════════════════════════ */
function gerarRespostaLocal(txt, n) {
  const nome = nomeUsuario ? ` **${nomeUsuario}**` : '';

  /* Dor com localização */
  if (/(dor|doi|doendo|doeando)/.test(n)) {
    const mapa = { cabeca: 'cefaleia — pode ser tensional, enxaqueca ou sinusite', barriga: 'gastrite, cólica intestinal ou indigestão', costas: 'tensão muscular, hérnia de disco ou problema postural', pescoco: 'torcicolo ou tensão muscular', joelho: 'artrose, lesão de menisco ou tendinite', peito: 'atenção! pode ser cardíaco — avalie com médico', ouvido: 'otite ou disfunção da mandíbula' };
    for (const [parte, causa] of Object.entries(mapa)) {
      if (n.includes(parte)) {
        const isEmg = parte === 'peito';
        return { txt: `Dor no(a) **${parte}** pode indicar: ${causa}.\n\n**Primeiros cuidados:**\n- Repouso\n- Compressa fria nas primeiras 48h, quente depois\n- Ibuprofeno 400mg ou Dipirona para aliviar\n\n${isEmg ? '🚨 **Dor no peito com falta de ar: SAMU 192 imediatamente!**' : '⚠️ Dor intensa, crescente ou persistente: consulte um médico.'}\n\nHá quanto tempo está com essa dor? Me conta mais!`, src: 'Base Médica', card: null, fala: `Dor no ${parte} pode ser ${causa.split(',')[0]}. Me conta há quanto tempo está com essa dor?`, emg: isEmg };
      }
    }
    return { txt: `Sinto que você está com dor. 😔 Pode me dizer **onde** está a dor e há quanto tempo?\n\nCom essas informações consigo ajudar muito melhor! 🤗\n\n⚠️ Dor no peito + falta de ar = **SAMU 192 agora**`, src: '', card: null, fala: 'Pode me dizer onde está a dor e há quanto tempo? Assim posigo ajudar muito melhor.', emg: false };
  }

  /* Cansaço */
  if (/(cansaco|cansada|cansado|sem energia|fraqueza|fadiga|esgotado|esgotada)/.test(n)) {
    return { txt: `Cansaço persistente tem muitas causas possíveis! Vamos investigar? 🔍\n\n**Causas mais comuns:**\n- 😴 Privação de sono (< 7h/noite)\n- 💧 Desidratação\n- 🩸 Anemia ferropriva (falta de ferro)\n- ☀️ Deficiência de Vitamina D\n- 🦋 Hipotireoidismo\n- 🧠 Depressão ou ansiedade crônica\n- 🍬 Picos de glicemia\n\n**O que fazer agora:**\n1. Garantir 7-9h de sono\n2. Beber mais água\n3. Exames: Hemograma, Ferritina, Vitamina D, TSH\n\nHá quanto tempo está assim?`, src: 'Base Médica', card: null, fala: 'Cansaço persistente pode ser anemia, falta de vitamina D, hipotireoidismo ou privação de sono. Faça exames para investigar.', emg: false };
  }

  /* Não compreendido — resposta fofa */
  const sugestoes = [
    '"o que é diabetes?"', 'calorias do frango', 'exercício para emagrecer',
    '"vitamina D"', 'como dormir melhor', 'remédio para azia', 'primeiros socorros engasgo',
    '"meu peso é 70kg e altura 1,75m"'
  ];
  const s1 = sugestoes[Math.floor(Math.random() * sugestoes.length)];
  const s2 = sugestoes[Math.floor(Math.random() * sugestoes.length)];

  return {
    txt: `Hmm${nome}, não tenho certeza se entendi bem essa pergunta. 🤔\n\nMas posso ajudar com muitas coisas:\n- 🩺 **Saúde:** doenças, sintomas, remédios\n- 🥗 **Nutrição:** calorias, alimentos, dietas\n- 🏃 **Exercícios:** treinos por objetivo\n- 🧠 **Saúde mental:** ansiedade, depressão, estresse\n- 📊 **Calculadoras:** IMC, hidratação, calorias\n- 🆘 **Primeiros socorros:** o que fazer em emergências\n- 💙 **Conversa:** estou aqui para ouvir você!\n\nTente algo como: *${s1}* ou *${s2}* 😊`,
    src: '', card: null,
    fala: `Não entendi bem. Pode reformular? Estou aqui para ajudar com saúde, remédios, nutrição, exercícios ou o que precisar!`,
    emg: false
  };
}

/* ════════════════════════════════════════════════════════
   ENVIO PRINCIPAL
════════════════════════════════════════════════════════ */
async function enviar() {
  const inp = document.getElementById('perg');
  const txt = inp?.value.trim();
  if (!txt || document.getElementById('sbtn')?.disabled) return;

  inp.value = '';
  inp.style.height = 'auto';
  document.getElementById('sbtn').disabled = true;

  addMsg(txt, 'user');
  addTyping();

  let result = null;
  try {
    result = await rotear(txt);
  } catch (e) {
    console.error('Baymax error:', e);
    result = gerarRespostaLocal(txt, norm(txt));
  }

  rmTy();
  clrSt();
  addMsg(result.txt, 'bot', result.src || '', result.card || null, result.emg || false, result.mood || '');
  if (result.fala) falar(result.fala);
  document.getElementById('sbtn').disabled = false;
}

/* ════════════════════════════════════════════════════════
   INICIALIZAÇÃO
════════════════════════════════════════════════════════ */
window.addEventListener('load', () => {
  /* Pré-carrega vozes nativas */
  if (window.speechSynthesis) {
    window.speechSynthesis.getVoices();
    window.speechSynthesis.onvoiceschanged = () => window.speechSynthesis.getVoices();
  }

  /* Altura dinâmica para mobile */
  function fixH() {
    const sels = ['header', '.vbar', '#sugs', '#sbar', '.iarea'];
    const used = sels.reduce((s, sel) => {
      const e = document.querySelector(sel);
      return s + (e ? e.offsetHeight : 0);
    }, 0);
    const c = document.getElementById('chat');
    if (c) c.style.maxHeight = (window.innerHeight - used - 2) + 'px';
  }
  window.addEventListener('resize', fixH);
  setTimeout(fixH, 80);

  /* Mensagem de boas-vindas */
  setTimeout(() => {
    const h = new Date().getHours();
    const G = h < 12 ? '☀️ Bom dia' : h < 18 ? '🌤️ Boa tarde' : '🌙 Boa noite';
    const Gv = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
    addMsg(
      `${G}! Eu sou o **Baymax**, seu assistente pessoal de saúde e bem-estar. 🤖❤️\n\nEstou aqui para te ajudar com **saúde, doenças, remédios, nutrição, exercícios, vitaminas, IMC** e muito mais.\n\nTambém estou aqui se você precisar de **apoio emocional** ou só quiser **conversar**. 💙\n\nComo posso cuidar de você hoje?`,
      'bot', ''
    );
    /* Só fala após interação (exigência do browser) */
    document.addEventListener('click', function falaIntro() {
      falar(`${Gv}! Eu sou o Baymax, seu assistente de saúde. Estou aqui para cuidar de você com muito carinho!`);
      document.removeEventListener('click', falaIntro);
    }, { once: true });
  }, 500);
});

/* ═══════════════════════════════════════════════════════════════
   BAYMAX 5 — CAMADA CONVERSACIONAL
   Saudação + contexto + escuta contínua + data/hora + Fish Audio
   ADICIONAR AO FINAL DO ARQUIVO
═══════════════════════════════════════════════════════════════ */

(() => {
  'use strict';

  /* ── ESTADO DA CONVERSA ── */

  let baymaxConversaAtiva = true;
  let baymaxHistorico = [];
  let baymaxEscuta = null;
  let baymaxEscutando = false;
  let baymaxFalando = false;
  let baymaxIniciado = false;
  let baymaxAudioAtual = null;
  let baymaxUltimaFala = '';
  let baymaxPausado = false;

  const BAYMAX_MAX_MEMORIA = 12;

  const baymaxGuardar = (usuario, resposta) => {
    baymaxHistorico.push({
      usuario,
      resposta,
      horario: new Date()
    });

    if (baymaxHistorico.length > BAYMAX_MAX_MEMORIA) {
      baymaxHistorico.shift();
    }
  };

  const baymaxUltimaMensagem = () =>
    baymaxHistorico[baymaxHistorico.length - 1] || null;

  /* ── SAUDAÇÕES EXPANDIDAS ── */

  const BAYMAX_SAUDACOES = [
    'Olá! Que bom ter você por aqui. Como está se sentindo?',
    'Opa! Estava esperando você. Como posso ajudar hoje?',
    'Oi! Como estão as coisas por aí?',
    'Olá! Sou todo ouvidos. O que temos para hoje?',
    'E aí! Como você está? Tudo tranquilo?',
    'Que bom que voltou! Como está seu dia?',
    'Oi, oi! Vamos conversar? Como você está?',
    'Olá! Espero que esteja tendo um bom dia. Como posso ajudar?',
    'Opa! Pode falar comigo. Estou ouvindo.',
    'Ei! Que bom encontrar você novamente. Como se sente?',
    'Olá! Vamos cuidar um pouquinho de você hoje?',
    'Oi! Tem alguma coisa acontecendo que gostaria de compartilhar?',
    'Bom te ver! Como está sua saúde e seu bem-estar?',
    'Olá! Estou pronto para nossa conversa. Por onde começamos?',
    'E aí! Pode ficar à vontade. Estou aqui para ajudar.',
    'Oi! Como está seu humor hoje?',
    'Olá! Quer conversar sobre alguma coisa ou precisa de ajuda?',
    'Que prazer receber sua visita! Como posso cuidar de você?',
    'Opa! Cheguei. Me conta, como você está?',
    'Olá novamente! O que está passando pela sua cabeça hoje?',
    'Oi! Vamos conversar sem pressa. Como você está?',
    'Estou aqui! O que gostaria de me contar?',
    'Olá! Espero que esteja tudo bem. Como posso ajudar?',
    'Ei! Senti sua falta por aqui. Como você está hoje?',
    'Oi! Pode começar, estou prestando atenção.'
  ];

  const baymaxSaudacao = () => {
    const hora = new Date().getHours();

    let periodo = 'Olá';

    if (hora >= 5 && hora < 12) periodo = 'Bom dia';
    else if (hora >= 12 && hora < 18) periodo = 'Boa tarde';
    else periodo = 'Boa noite';

    const frase = BAYMAX_SAUDACOES[
      Math.floor(Math.random() * BAYMAX_SAUDACOES.length)
    ];

    return `${periodo}! ${frase}`;
  };

  /* ── DATA E HORÁRIO DO DISPOSITIVO ── */

  function baymaxDataHora(pergunta) {
    const agora = new Date();

    const data = agora.toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });

    const horario = agora.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit'
    });

    const n = norm(pergunta);

    if (/(que dia|qual dia|dia de hoje|data de hoje|que data|qual a data)/.test(n)) {
      return `Consultei o relógio do dispositivo. Hoje é ${data}.`;
    }

    if (/(que horas|qual horario|horas sao|horario agora|hora atual)/.test(n)) {
      return `Agora são ${horario}.`;
    }

    return `Hoje é ${data} e agora são ${horario}.`;
  }

  /* ── CAMADA DE PENSAMENTO E CONTEXTO ── */

  function baymaxPensar(txt) {
    const n = norm(txt);
    const ultima = baymaxUltimaMensagem();

    // Interjeição de dor
    if (/^ai$/.test(n)) {
      return {
        txt: 'Ouvi uma interjeição de dor, qual a sua queixa?',
        fala: 'Ouvi uma interjeição de dor, qual a sua queixa?'
      };
    }

    // Encerramento natural
    if (
      /(estou me sentindo melhor|ja estou melhor|estou melhor agora|me sinto melhor|agora estou bem)/.test(n)
    ) {
      baymaxConversaAtiva = false;
      baymaxPausado = true;

      return {
        txt: 'Fico muito feliz em saber disso! Foi um prazer conversar com você. Continue cuidando de si mesmo. Estarei aqui quando precisar. Até logo!',
        fala: 'Fico muito feliz em saber disso! Foi um prazer conversar com você. Continue se cuidando. Até logo!',
        encerrar: true
      };
    }

    // Data e horário
    if (
      /(que dia|qual dia|dia de hoje|data de hoje|que data|qual a data|que horas|qual horario|horas sao|horario agora|hora atual)/.test(n)
    ) {
      const resposta = baymaxDataHora(txt);
      return { txt: resposta, fala: resposta };
    }

    // Saudações variadas
    if (
      /^(oi|ola|ola baymax|oi baymax|hey|hello|opa|eai|e ae|e ai|iae|salve|bom dia|boa tarde|boa noite|tudo bem baymax|fala baymax|fala ai|olaaa|oie|ooi|yo)$/.test(n)
    ) {
      const resposta = baymaxSaudacao();
      return { txt: resposta, fala: resposta };
    }

    // Quando o usuário retorna
    if (/(voltei|estou de volta|voltei baymax)/.test(n)) {
      return {
        txt: 'Que bom que voltou! Nossa conversa continua. Como você está agora?',
        fala: 'Que bom que voltou! Como você está agora?'
      };
    }

    // Agradecimentos
    if (/^(obrigado|obrigada|valeu|muito obrigado|muito obrigada)$/.test(n)) {
      return {
        txt: 'Não precisa agradecer! Fico feliz em poder ajudar. Tem mais alguma coisa que gostaria de conversar?',
        fala: 'Não precisa agradecer! Fico feliz em poder ajudar.'
      };
    }

    // Respostas curtas dependentes do contexto
    if (ultima && /^(sim|nao|não|talvez|acho que sim|acho que nao|mais ou menos|um pouco)$/.test(n)) {
      return {
        txt: `Entendi. Quero compreender melhor o que você quis dizer. Pode me explicar um pouquinho mais?`,
        fala: 'Entendi. Pode me explicar um pouquinho mais?'
      };
    }

    // Conversa sobre o próprio Baymax
    if (/(voce e um robo|voce e uma inteligencia artificial|voce e real|voce pensa|voce sente)/.test(n)) {
      return {
        txt: 'Sou o Baymax! Fui desenvolvido para conversar, oferecer informações e ajudar no cuidado com a saúde. Não tenho sentimentos como uma pessoa, mas posso reconhecer o contexto da nossa conversa e responder de maneira atenciosa.',
        fala: 'Sou o Baymax! Fui desenvolvido para conversar e ajudar no cuidado com a saúde.'
      };
    }

    // Continuidade da conversa
    if (ultima && /(e voce|e vc|e contigo|e com voce|e com vc)/.test(n)) {
      return {
        txt: 'Obrigado por perguntar! Estou funcionando normalmente e pronto para continuar nossa conversa. Mas quero saber mais sobre você. Como está se sentindo?',
        fala: 'Estou funcionando normalmente e pronto para conversar. E você, como está?'
      };
    }

    return null;
  }

  /* ── INTEGRAÇÃO COM O ROTEADOR ORIGINAL ── */

  const baymaxRoteadorOriginal = rotear;

  rotear = async function (txt) {
    const especial = baymaxPensar(txt);

    if (especial) {
      baymaxGuardar(txt, especial.txt);

      return {
        txt: especial.txt,
        src: '',
        card: null,
        fala: especial.fala,
        emg: false,
        encerrar: especial.encerrar || false
      };
    }

    const resultado = await baymaxRoteadorOriginal(txt);

    if (resultado && resultado.txt) {
      baymaxGuardar(txt, resultado.txt);
    }

    return resultado;
  };

  /* ── VOZ EXCLUSIVA FISH AUDIO ── */
  /* Não utiliza SpeechSynthesis como fallback. */

  falar = async function (texto) {
    if (!vozAtiva || !texto || baymaxFalando) return;

    const limpo = limparParaVoz(texto)
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 260);

    if (!limpo) return;

    baymaxFalando = true;
    baymaxUltimaFala = limpo;

    // Pausa a escuta enquanto o Baymax fala
    if (baymaxEscuta && baymaxEscutando) {
      try {
        baymaxEscuta.stop();
      } catch (e) { }
    }

    try {
      setSt('Baymax está falando...', true);

      const url = 'https://api.fish.audio/v1/tts';

      const resposta = await fetch(
        CORS_PROXY + encodeURIComponent(url),
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${FISH_API_KEY}`,
            'Content-Type': 'application/json',
            'model': 's2.1-pro-free'
          },
          body: JSON.stringify({
            text: limpo,
            reference_id: FISH_VOICE_ID,
            format: 'mp3'
          })
        }
      );

      if (!resposta.ok) {
        throw new Error('Falha na geração de voz: ' + resposta.status);
      }

      const blob = await resposta.blob();
      const audioURL = URL.createObjectURL(blob);

      baymaxAudioAtual = new Audio(audioURL);

      baymaxAudioAtual.onended = () => {
        URL.revokeObjectURL(audioURL);
        baymaxFinalizarFala();
      };

      baymaxAudioAtual.onerror = () => {
        URL.revokeObjectURL(audioURL);
        baymaxFinalizarFala();
      };

      await baymaxAudioAtual.play();

    } catch (erro) {
      console.error('Baymax Fish Audio:', erro);
      setSt('Não consegui gerar minha voz agora.');
      baymaxFinalizarFala();
    }
  };

  function baymaxFinalizarFala() {
    baymaxFalando = false;
    clrSt();

    if (
      baymaxConversaAtiva &&
      !baymaxPausado &&
      baymaxIniciado
    ) {
      setTimeout(baymaxIniciarEscuta, 650);
    }
  }

  /* ── MICROFONE AUTOMÁTICO E CONTÍNUO ── */

  function baymaxIniciarEscuta() {
    if (
      !SR ||
      !baymaxIniciado ||
      !baymaxConversaAtiva ||
      baymaxPausado ||
      baymaxFalando ||
      document.activeElement?.id === 'perg'
    ) return;

    if (baymaxEscutando) return;

    try {
      if (!baymaxEscuta) {
        baymaxEscuta = new SR();

        baymaxEscuta.lang = 'pt-BR';
        baymaxEscuta.continuous = true;
        baymaxEscuta.interimResults = false;
        baymaxEscuta.maxAlternatives = 1;

        baymaxEscuta.onstart = () => {
          baymaxEscutando = true;
          setSt('Baymax está ouvindo...');
        };

        baymaxEscuta.onresult = event => {
          const resultado = event.results[event.results.length - 1];

          if (!resultado.isFinal) return;

          const texto = resultado[0].transcript.trim();

          if (!texto || baymaxFalando || !baymaxConversaAtiva) return;

          const campo = document.getElementById('perg');

          if (campo) {
            campo.value = texto;
            enviar();
          }
        };

        baymaxEscuta.onerror = evento => {
          baymaxEscutando = false;

          if (
            evento.error !== 'no-speech' &&
            evento.error !== 'aborted'
          ) {
            console.warn('Baymax microfone:', evento.error);
          }
        };

        baymaxEscuta.onend = () => {
          baymaxEscutando = false;

          if (
            baymaxConversaAtiva &&
            !baymaxPausado &&
            !baymaxFalando &&
            baymaxIniciado &&
            document.activeElement?.id !== 'perg'
          ) {
            setTimeout(baymaxIniciarEscuta, 700);
          }
        };
      }

      baymaxEscuta.start();

    } catch (erro) {
      baymaxEscutando = false;
      console.warn('Não foi possível iniciar a escuta:', erro);
    }
  }

  function baymaxPararEscuta() {
    if (baymaxEscuta && baymaxEscutando) {
      try {
        baymaxEscuta.stop();
      } catch (e) { }
    }
  }

  /* ── ATIVAÇÃO AUTOMÁTICA ── */

  function baymaxAtivar() {
    if (baymaxIniciado) return;

    baymaxIniciado = true;
    baymaxConversaAtiva = true;
    baymaxPausado = false;

    baymaxIniciarEscuta();
  }

  // O navegador exige uma interação inicial para liberar o microfone.
  // Depois disso, a escuta é contínua, sem apertar o botão novamente.

  document.addEventListener('click', baymaxAtivar, { once: true });

  document.addEventListener('keydown', baymaxAtivar, { once: true });

  // Pausa a escuta quando o usuário começa a digitar.
  document.getElementById('perg')?.addEventListener('focus', () => {
    baymaxPararEscuta();
  });

  // Retoma automaticamente quando o usuário termina de digitar.
  document.getElementById('perg')?.addEventListener('blur', () => {
    if (baymaxConversaAtiva && !baymaxPausado) {
      setTimeout(baymaxIniciarEscuta, 800);
    }
  });

  /* ── ENCERRAMENTO DA CONVERSA ── */

  const baymaxEnviarOriginal = enviar;

  enviar = async function () {
    if (!baymaxConversaAtiva) {
      const campo = document.getElementById('perg');
      const texto = campo?.value.trim();

      if (!texto) return;

      // Uma nova mensagem pode reabrir a conversa.
      baymaxConversaAtiva = true;
      baymaxPausado = false;
    }

    const campo = document.getElementById('perg');
    const texto = campo?.value.trim();

    if (!texto) return;

    await baymaxEnviarOriginal();

    const n = norm(texto);

    if (
      /(estou me sentindo melhor|ja estou melhor|estou melhor agora|me sinto melhor|agora estou bem)/.test(n)
    ) {
      baymaxConversaAtiva = false;
      baymaxPausado = true;
      baymaxPararEscuta();

      if (baymaxAudioAtual) {
        // Não interrompe a despedida; apenas impede novas escutas.
      }
    }
  };

  console.log('Baymax Conversacional 1.0 carregado.');
})();
