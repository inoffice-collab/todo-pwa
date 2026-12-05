(() => {
  "use strict";
  const DB_NAME = "todo-pwa-db";
  const STORE = "tasks";
  const $ = (id) => document.getElementById(id);
  let db;
  let tasks = [];
  let currentFilter = "all";
  let editingId = null;
  let toastTimer;

  function notify(message) {
    const el = $("toast");
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2400);
  }

  function openDatabase() {
    return new Promise((resolve, reject) => {
      if (!("indexedDB" in window)) return reject(new Error("เบราว์เซอร์นี้ไม่รองรับ IndexedDB"));
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(STORE)) {
          database.createObjectStore(STORE, { keyPath: "id" });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  function transaction(mode, action) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const store = tx.objectStore(STORE);
      let request;
      try { request = action(store); } catch (error) { reject(error); return; }
      tx.oncomplete = () => resolve(request ? request.result : undefined);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error("บันทึกข้อมูลไม่สำเร็จ"));
    });
  }

  async function loadTasks() {
    tasks = await transaction("readonly", store => store.getAll());
    tasks.sort((a, b) => b.createdAt - a.createdAt);
    render();
  }
  async function saveTask(task) {
    await transaction("readwrite", store => store.put(task));
    await loadTasks();
  }
  async function deleteTask(id) {
    await transaction("readwrite", store => store.delete(id));
    await loadTasks();
  }

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  }
  function priorityText(priority) {
    return priority === "high" ? "ความสำคัญสูง" : priority === "low" ? "ความสำคัญต่ำ" : "ปกติ";
  }

  function render() {
    const done = tasks.filter(t => t.completed).length;
    $("totalCount").textContent = tasks.length;
    $("pendingCount").textContent = tasks.length - done;
    $("doneCount").textContent = done;
    const search = $("searchInput").value.trim().toLocaleLowerCase();
    const visible = tasks.filter(task => {
      const matchesFilter = currentFilter === "all" || (currentFilter === "done" ? task.completed : !task.completed);
      const matchesSearch = `${task.title} ${task.category} ${priorityText(task.priority)}`.toLocaleLowerCase().includes(search);
      return matchesFilter && matchesSearch;
    });
    $("listSubtitle").textContent = `แสดง ${visible.length} จาก ${tasks.length} รายการ`;
    $("taskList").innerHTML = visible.map(task => `
      <article class="task-item ${task.completed ? "completed" : ""}">
        <input class="task-check" type="checkbox" data-action="toggle" data-id="${task.id}" ${task.completed ? "checked" : ""} aria-label="ทำเครื่องหมายว่าเสร็จแล้ว">
        <div class="task-main">
          <div class="task-title">${escapeHTML(task.title)}</div>
          <div class="task-meta"><span class="tag">${escapeHTML(task.category)}</span><span class="tag priority-${task.priority}">${priorityText(task.priority)}</span></div>
        </div>
        <div class="task-actions">
          <button class="icon-button" type="button" data-action="edit" data-id="${task.id}" aria-label="แก้ไขรายการ">✎</button>
          <button class="icon-button" type="button" data-action="delete" data-id="${task.id}" aria-label="ลบรายการ">×</button>
        </div>
      </article>`).join("");
    $("emptyState").classList.toggle("hidden", visible.length !== 0);
  }

  $("taskForm").addEventListener("submit", async event => {
    event.preventDefault();
    const title = $("taskTitle").value.trim();
    if (!title) return;
    const task = { id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`, title,
      category: $("taskCategory").value, priority: $("taskPriority").value, completed: false, createdAt: Date.now(), updatedAt: Date.now() };
    try {
      await saveTask(task);
      $("taskForm").reset();
      $("taskTitle").focus();
      notify("เพิ่มรายการแล้ว");
    } catch (error) { console.error(error); notify("บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง"); }
  });

  $("taskList").addEventListener("click", async event => {
    const control = event.target.closest("[data-action]");
    if (!control || control.dataset.action === "toggle") return;
    const task = tasks.find(t => t.id === control.dataset.id);
    if (!task) return;
    if (control.dataset.action === "delete") {
      if (confirm(`ต้องการลบ “${task.title}” หรือไม่?`)) {
        await deleteTask(task.id); notify("ลบรายการแล้ว");
      }
    } else if (control.dataset.action === "edit") {
      editingId = task.id;
      $("editTitle").value = task.title;
      $("editCategory").value = task.category;
      $("editPriority").value = task.priority;
      $("editDialog").showModal();
      $("editTitle").focus();
    }
  });

  $("taskList").addEventListener("change", async event => {
    const control = event.target;
    if (control.dataset.action !== "toggle") return;
    const task = tasks.find(t => t.id === control.dataset.id);
    if (!task) return;
    task.completed = control.checked;
    task.updatedAt = Date.now();
    await saveTask(task);
    notify(task.completed ? "ทำรายการเสร็จแล้ว" : "ย้ายกลับไปงานค้างแล้ว");
  });

  $("editForm").addEventListener("submit", async event => {
    if (event.submitter && event.submitter.value === "cancel") return;
    event.preventDefault();
    const task = tasks.find(t => t.id === editingId);
    const title = $("editTitle").value.trim();
    if (!task || !title) return;
    task.title = title;
    task.category = $("editCategory").value;
    task.priority = $("editPriority").value;
    task.updatedAt = Date.now();
    await saveTask(task);
    $("editDialog").close();
    notify("แก้ไขรายการแล้ว");
  });

  document.querySelectorAll(".filter").forEach(button => button.addEventListener("click", () => {
    currentFilter = button.dataset.filter;
    document.querySelectorAll(".filter").forEach(item => item.classList.toggle("active", item === button));
    render();
  }));
  $("searchInput").addEventListener("input", render);

  $("clearDoneBtn").addEventListener("click", async () => {
    const completed = tasks.filter(task => task.completed);
    if (!completed.length) return notify("ไม่มีงานที่เสร็จแล้ว");
    if (!confirm(`ลบรายการที่เสร็จแล้วทั้งหมด ${completed.length} รายการหรือไม่?`)) return;
    await transaction("readwrite", store => completed.forEach(task => store.delete(task.id)));
    await loadTasks();
    notify("ลบงานที่เสร็จแล้วเรียบร้อย");
  });

  $("exportBtn").addEventListener("click", () => {
    const backup = { app: "todo-pwa", version: 1, exportedAt: new Date().toISOString(), tasks };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `todo-backup-${new Date().toISOString().slice(0,10)}.json`;
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
    notify("ส่งออกข้อมูลแล้ว");
  });

  $("importBtn").addEventListener("click", () => $("importFile").click());
  $("importFile").addEventListener("change", async event => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const incoming = Array.isArray(parsed) ? parsed : parsed.tasks;
      if (!Array.isArray(incoming)) throw new Error("รูปแบบไฟล์ไม่ถูกต้อง");
      const valid = incoming.filter(t => t && typeof t.title === "string" && t.title.trim())
        .map(t => ({
          id: typeof t.id === "string" ? t.id : `${Date.now()}-${Math.random()}`,
          title: t.title.trim().slice(0,120),
          category: ["งาน","ส่วนตัว","ซื้อของ","อื่น ๆ"].includes(t.category) ? t.category : "อื่น ๆ",
          priority: ["low","normal","high"].includes(t.priority) ? t.priority : "normal",
          completed: Boolean(t.completed),
          createdAt: Number(t.createdAt) || Date.now(),
          updatedAt: Number(t.updatedAt) || Date.now()
        }));
      if (!valid.length && incoming.length) throw new Error("ไม่พบรายการที่นำเข้าได้");
      if (!confirm(`นำเข้า ${valid.length} รายการ? รายการที่มี ID ซ้ำจะถูกเขียนทับ`)) return;
      await transaction("readwrite", store => valid.forEach(task => store.put(task)));
      await loadTasks();
      notify(`นำเข้า ${valid.length} รายการแล้ว`);
    } catch (error) { alert(`นำเข้าไม่สำเร็จ: ${error.message}`); }
    finally { event.target.value = ""; }
  });

  let deferredInstallPrompt = null;
  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    deferredInstallPrompt = event;
    $("installBtn").classList.remove("hidden");
  });
  $("installBtn").addEventListener("click", async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    $("installBtn").classList.add("hidden");
  });
  window.addEventListener("appinstalled", () => {
    $("installBtn").classList.add("hidden");
    notify("ติดตั้งแอปเรียบร้อยแล้ว");
  });

  async function start() {
    try {
      db = await openDatabase();
      await loadTasks();
    } catch (error) {
      console.error(error);
      notify("ไม่สามารถเปิดฐานข้อมูลในเครื่องได้");
    }
    if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
      try { await navigator.serviceWorker.register("./sw.js"); }
      catch (error) { console.error("Service Worker registration failed:", error); }
    }
  }
  start();
})();
