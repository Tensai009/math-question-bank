let taxonomy = { boards: [] };
let allQuestions = [];
let worksheetIds = [];

const els = {
  board: document.getElementById("filter-board"),
  paper: document.getElementById("filter-paper"),
  topic: document.getElementById("filter-topic"),
  year: document.getElementById("filter-year"),
  search: document.getElementById("filter-search"),
  resetBtn: document.getElementById("reset-filters-btn"),
  resultsCount: document.getElementById("results-count"),
  questionList: document.getElementById("question-list"),
  worksheetCount: document.getElementById("worksheet-count"),
  openWorksheetBtn: document.getElementById("open-worksheet-btn"),
  closeWorksheetBtn: document.getElementById("close-worksheet-btn"),
  worksheetModal: document.getElementById("worksheet-modal"),
  worksheetItems: document.getElementById("worksheet-items"),
  worksheetTitle: document.getElementById("worksheet-title"),
  includeMs: document.getElementById("include-ms-checkbox"),
  clearWorksheetBtn: document.getElementById("clear-worksheet-btn"),
  printWorksheetBtn: document.getElementById("print-worksheet-btn"),
  printArea: document.getElementById("print-area"),
};

async function init() {
  try {
    const [taxRes, qRes] = await Promise.all([
      fetch("data/taxonomy.json"),
      fetch("data/questions.json"),
    ]);
    taxonomy = await taxRes.json();
    allQuestions = await qRes.json();

    populateBoards();
    populateTopics();
    populateYears();
    bindEvents();
    renderQuestions();
  } catch (err) {
    els.resultsCount.textContent = "Could not load data files.";
    els.questionList.innerHTML = `
      <div class="question-card">
        <strong>Local File Note:</strong> Browsers block <code>fetch()</code> when opening <code>index.html</code> directly via <code>file://</code>.
        View this site via <strong>GitHub Pages</strong> or run a local server (e.g., <code>python -m http.server</code> or VS Code Live Server).
      </div>`;
  }
}

function getBoardName(boardId) {
  const b = taxonomy.boards.find((x) => x.id === boardId);
  return b ? b.name : boardId;
}

function populateBoards() {
  taxonomy.boards.forEach((b) => {
    const opt = document.createElement("option");
    opt.value = b.id;
    opt.textContent = b.name;
    els.board.appendChild(opt);
  });
}

function populatePapers(boardId) {
  els.paper.innerHTML = '<option value="">All Papers</option>';
  const board = taxonomy.boards.find((b) => b.id === boardId);
  if (!board) {
    els.paper.disabled = true;
    return;
  }
  els.paper.disabled = false;
  board.papers.forEach((p) => {
    const opt = document.createElement("option");
    opt.value = p;
    opt.textContent = p;
    els.paper.appendChild(opt);
  });
}

function populateTopics(boardId = "") {
  const prev = els.topic.value;
  els.topic.innerHTML = '<option value="">All Topics</option>';
  const topicSet = new Set();

  if (boardId) {
    const board = taxonomy.boards.find((b) => b.id === boardId);
    if (board) board.topics.forEach((t) => topicSet.add(t));
    allQuestions
      .filter((q) => q.board === boardId)
      .forEach((q) => q.topics.forEach((t) => topicSet.add(t)));
  } else {
    taxonomy.boards.forEach((b) => b.topics.forEach((t) => topicSet.add(t)));
    allQuestions.forEach((q) => q.topics.forEach((t) => topicSet.add(t)));
  }

  [...topicSet].sort().forEach((t) => {
    const opt = document.createElement("option");
    opt.value = t;
    opt.textContent = t;
    els.topic.appendChild(opt);
  });

  if ([...topicSet].includes(prev)) els.topic.value = prev;
}

function populateYears() {
  const years = [...new Set(allQuestions.map((q) => q.year))].sort((a, b) => b - a);
  years.forEach((y) => {
    const opt = document.createElement("option");
    opt.value = y;
    opt.textContent = y;
    els.year.appendChild(opt);
  });
}

function bindEvents() {
  els.board.addEventListener("change", () => {
    populatePapers(els.board.value);
    populateTopics(els.board.value);
    renderQuestions();
  });
  els.paper.addEventListener("change", renderQuestions);
  els.topic.addEventListener("change", renderQuestions);
  els.year.addEventListener("change", renderQuestions);
  els.search.addEventListener("input", renderQuestions);

  els.resetBtn.addEventListener("click", () => {
    els.board.value = "";
    populatePapers("");
    populateTopics("");
    els.year.value = "";
    els.search.value = "";
    renderQuestions();
  });

  els.openWorksheetBtn.addEventListener("click", () => {
    renderWorksheetModal();
    els.worksheetModal.classList.remove("hidden");
  });
  els.closeWorksheetBtn.addEventListener("click", () => {
    els.worksheetModal.classList.add("hidden");
  });
  els.clearWorksheetBtn.addEventListener("click", () => {
    worksheetIds = [];
    updateWorksheetCount();
    renderWorksheetModal();
    renderQuestions();
  });
  els.printWorksheetBtn.addEventListener("click", printWorksheet);
}

function createImageElement(src, label) {
  const wrap = document.createElement("div");
  wrap.className = "question-img-wrap";

  const img = document.createElement("img");
  img.src = src;
  img.alt = label;
  img.loading = "lazy";
  img.onerror = () => {
    wrap.innerHTML = `<div class="img-placeholder">Waiting for screenshot:<br><strong>${src}</strong></div>`;
  };

  wrap.appendChild(img);
  return wrap;
}

function renderQuestions() {
  const bVal = els.board.value;
  const pVal = els.paper.value;
  const tVal = els.topic.value;
  const yVal = els.year.value;
  const sVal = els.search.value.trim().toLowerCase();

  const filtered = allQuestions.filter((q) => {
    if (bVal && q.board !== bVal) return false;
    if (pVal && q.paper !== pVal) return false;
    if (tVal && !q.topics.includes(tVal)) return false;
    if (yVal && String(q.year) !== yVal) return false;
    if (sVal) {
      const hay = `${q.id} ${q.question_num} ${q.notes || ""} ${q.topics.join(" ")}`.toLowerCase();
      if (!hay.includes(sVal)) return false;
    }
    return true;
  });

  els.resultsCount.textContent = `Showing ${filtered.length} of ${allQuestions.length} questions`;
  els.questionList.innerHTML = "";

  if (filtered.length === 0) {
    els.questionList.innerHTML = '<div class="question-card">No matching questions found.</div>';
    return;
  }

  filtered.forEach((q) => {
    const card = document.createElement("article");
    card.className = "question-card";
    const inSheet = worksheetIds.includes(q.id);

    card.innerHTML = `
      <div class="card-header">
        <div>
          <div class="card-title">${getBoardName(q.board)} — ${q.paper} (${q.year} ${q.session || ""})</div>
          <div class="card-meta">Variant ${q.variant || "-"} · ${q.question_num} · Difficulty: ${"★".repeat(q.difficulty || 1)}</div>
          <div class="tags">${q.topics.map((t) => `<span class="tag">${t}</span>`).join("")}</div>
        </div>
      </div>
    `;

    card.appendChild(createImageElement(q.image, q.id));

    if (q.notes) {
      const noteEl = document.createElement("div");
      noteEl.className = "notes-box";
      noteEl.innerHTML = `<strong>Note:</strong> ${q.notes}`;
      card.appendChild(noteEl);
    }

    const actions = document.createElement("div");
    actions.className = "card-actions";

    const addBtn = document.createElement("button");
    addBtn.className = inSheet ? "btn-selected" : "btn-secondary";
    addBtn.textContent = inSheet ? "✓ In Worksheet" : "+ Add to Worksheet";
    addBtn.onclick = () => toggleWorksheet(q.id);
    actions.appendChild(addBtn);

    let msBox = null;
    if (q.ms_image) {
      const msBtn = document.createElement("button");
      msBtn.className = "btn-secondary";
      msBtn.textContent = "Show Mark Scheme";
      msBox = document.createElement("div");
      msBox.className = "ms-container hidden";
      msBox.appendChild(createImageElement(q.ms_image, `${q.id} Mark Scheme`));

      msBtn.onclick = () => {
        const hidden = msBox.classList.toggle("hidden");
        msBtn.textContent = hidden ? "Show Mark Scheme" : "Hide Mark Scheme";
      };
      actions.appendChild(msBtn);
    }

    card.appendChild(actions);
    if (msBox) card.appendChild(msBox);
    els.questionList.appendChild(card);
  });

  if (window.renderMathInElement) {
    renderMathInElement(els.questionList, {
      delimiters: [
        { left: "$$", right: "$$", display: true },
        { left: "$", right: "$", display: false },
      ],
    });
  }
}

function toggleWorksheet(id) {
  if (worksheetIds.includes(id)) {
    worksheetIds = worksheetIds.filter((x) => x !== id);
  } else {
    worksheetIds.push(id);
  }
  updateWorksheetCount();
  renderQuestions();
}

function updateWorksheetCount() {
  els.worksheetCount.textContent = worksheetIds.length;
}

function renderWorksheetModal() {
  els.worksheetItems.innerHTML = "";
  if (worksheetIds.length === 0) {
    els.worksheetItems.innerHTML = "<li>No questions selected yet.</li>";
    return;
  }
  worksheetIds.forEach((id, idx) => {
    const q = allQuestions.find((x) => x.id === id);
    if (!q) return;
    const li = document.createElement("li");
    li.innerHTML = `<span><strong>${idx + 1}.</strong> ${getBoardName(q.board)} ${q.paper} (${q.year} ${q.question_num})</span>`;
    const rmBtn = document.createElement("button");
    rmBtn.className = "btn-secondary";
    rmBtn.textContent = "Remove";
    rmBtn.onclick = () => {
      toggleWorksheet(id);
      renderWorksheetModal();
    };
    li.appendChild(rmBtn);
    els.worksheetItems.appendChild(li);
  });
}

function printWorksheet() {
  const selected = worksheetIds
    .map((id) => allQuestions.find((x) => x.id === id))
    .filter(Boolean);

  if (selected.length === 0) return;

  let html = `<h1>${els.worksheetTitle.value || "Practice Problem Set"}</h1>`;
  selected.forEach((q, idx) => {
    html += `
      <div class="print-item">
        <h3>Question ${idx + 1} <small>(${getBoardName(q.board)} · ${q.paper} · ${q.year} ${q.question_num})</small></h3>
        <img src="${q.image}" alt="${q.id}" />
      </div>`;
  });

  if (els.includeMs.checked) {
    html += `<div class="print-ms-section"><h1>Mark Schemes</h1>`;
    selected.forEach((q, idx) => {
      if (!q.ms_image) return;
      html += `
        <div class="print-item">
          <h3>Question ${idx + 1} Mark Scheme</h3>
          <img src="${q.ms_image}" alt="${q.id} MS" />
        </div>`;
    });
    html += `</div>`;
  }

  els.printArea.innerHTML = html;
  window.print();
}

init();