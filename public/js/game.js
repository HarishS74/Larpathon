    (() => {
      "use strict";

      const DAY_START = 16 * 60; // 4:00 PM = 960
      const DAY_END = 22 * 60;   // 10:00 PM = 1320
      const TOTAL_GAME_MIN = DAY_END - DAY_START; // 360
      const GAME_MIN_PER_REAL_SEC = 4; // 90 real seconds = 360 game minutes
      const SWITCH_COST = 5;
      const BREAK_MIN = 30;
      const BREAK_ENERGY = 25;
      const ENERGY_DRAIN_PER_MIN = 0.2;
      const LOW_ENERGY_THRESHOLD = 25;
      const PING_WAIT_MIN = 20;
      const REPLY_COST = 15;
      const IGNORE_COST = 5;

      const SAMPLE_LEVEL = {
        tasks: [
          { id: "t1", title: "PBL review slides", minutes: 80, deadline: "18:30", mustDo: true },
          { id: "t2", title: "Intern bug fix", minutes: 90, deadline: "20:00", mustDo: true },
          { id: "t3", title: "Hackathon demo video", minutes: 60, deadline: "22:00", mustDo: true },
          { id: "t4", title: "Revise one unit", minutes: 45, deadline: "22:00", mustDo: false },
          { id: "t5", title: "Call home", minutes: 20, deadline: "21:00", mustDo: false }
        ],
        pings: [
          { at: "16:40", from: "Class group", text: "Did anyone start the slides??", urgent: false },
          { at: "17:30", from: "Friend", text: "Chai? 10 mins only", urgent: false },
          { at: "18:40", from: "Teammate", text: "Review moved up, send your part now", urgent: true },
          { at: "19:45", from: "Video app", text: "A new episode is out", urgent: false },
          { at: "21:00", from: "Friend", text: "Bro one small doubt", urgent: false }
        ]
      };

      const state = {
        screen: "start",
        levelSource: "sample", // "ai" | "sample"
        levelNotice: "",
        level: null,           // { tasks, pings }
        plannedOrder: [],      // task objects in player order
        // Runtime
        clockMin: DAY_START,
        energy: 100,
        tasks: [],             // runtime task clones with progress, done, late, lateNotified
        pings: [],             // runtime ping clones with atMin, status, activeRemaining
        activeTaskId: null,
        activePingIndex: -1,
        silenced: false,
        paused: false,
        soundOn: false,
        urgentHandled: false,
        urgentMissed: false,
        log: [],
        lastTimestamp: 0,
        rafId: null,
        lastSkyStage: "afternoon",
        lowEnergyWarned: false,
        focusTask: null,
        focusMin: 0,
        reviewCache: null
      };

      // DOM helpers
      const $ = (id) => document.getElementById(id);

      const screens = {
        start: $("screen-start"),
        building: $("screen-building"),
        plan: $("screen-plan"),
        play: $("screen-play"),
        result: $("screen-result")
      };

      // Audio (off by default, Web Audio gentle tones)
      let audioCtx = null;
      function playTone(freq, duration = 0.09, type = "sine", vol = 0.05) {
        if (!state.soundOn) return;
        try {
          if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.type = type;
          osc.frequency.value = freq;
          gain.gain.value = vol;
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start();
          gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);
          osc.stop(audioCtx.currentTime + duration);
        } catch {
          // Ignore audio errors on restricted devices
        }
      }

      function parseTimeToMin(str) {
        const [h, m] = String(str).split(":").map(Number);
        return h * 60 + m;
      }

      function formatClock12(totalMin) {
        const clamped = Math.max(DAY_START, Math.min(DAY_END, Math.floor(totalMin)));
        const h24 = Math.floor(clamped / 60);
        const m = clamped % 60;
        const suffix = h24 >= 12 ? "PM" : "AM";
        const h12 = h24 > 12 ? h24 - 12 : h24 === 0 ? 12 : h24;
        return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
      }

      function showScreen(name) {
        state.screen = name;
        Object.entries(screens).forEach(([key, el]) => {
          el.classList.toggle("active", key === name);
        });
        window.scrollTo({ top: 0, behavior: "auto" });
      }

      function setReaction(text) {
        $("reaction-text").textContent = text;
      }

      function addLog(action, taskTitle = "", urgent = false) {
        state.log.push({
          time: formatClock12(state.clockMin),
          action,
          task: taskTitle,
          urgent
        });
      }

      function getSkyInfo(min) {
        if (min < 18 * 60) return { stage: "afternoon", line: "Plenty of time. Probably." };
        if (min < 20 * 60) return { stage: "sunset", line: "Okay, focus." };
        if (min < 21 * 60 + 30) return { stage: "dusk", line: "This is the real part." };
        return { stage: "night", line: "Ship what you have." };
      }

      function escapeHtml(str) {
        return String(str)
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;")
          .replace(/'/g, "&#039;");
      }

      // ---- START SCREEN ----
      const plateInput = $("plate-input");
      const charCount = $("char-count");
      const startMsg = $("start-msg");

      plateInput.addEventListener("input", () => {
        const len = plateInput.value.length;
        charCount.textContent = `${len} / 500`;
        charCount.style.color = len > 500 ? "var(--alert)" : "var(--ink-soft)";
        if (!startMsg.classList.contains("hidden")) startMsg.classList.add("hidden");
      });

      function showStartMsg(text, isInfo = false) {
        startMsg.textContent = text;
        startMsg.classList.toggle("info", isInfo);
        startMsg.classList.remove("hidden");
      }

      
      $("btn-build").addEventListener("click", async () => {
        const text = plateInput.value.trim();
        if (!text) {
          showStartMsg("Write a line or two about tonight first.");
          plateInput.focus();
          return;
        }
        if (text.length > 500) {
          showStartMsg(`Please trim that under 500 characters (currently ${text.length}).`);
          plateInput.focus();
          return;
        }

        startMsg.classList.add("hidden");
        $("building-line").textContent = "Turning your evening into paper slips…";
        showScreen("building");

        try {
          const resp = await fetch("/api/game", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ mode: "level", text })
          });
          const data = await resp.json().catch(() => null);

          if (resp.status === 400 && data?.message) {
            showScreen("start");
            showStartMsg(data.message);
            return;
          }

          if (data && Array.isArray(data.tasks) && Array.isArray(data.pings)) {
            const source = data.source === "ai" ? "ai" : "sample";
            const notice = data.message || (data.rateLimited
              ? "Hit a rate limit (429), so we loaded a backup level."
              : "");
            loadLevelIntoPlan({ tasks: data.tasks, pings: data.pings }, source, notice);
            return;
          }

          loadLevelIntoPlan(
            SAMPLE_LEVEL,
            "sample",
            "Couldn't reach the AI builder, so we loaded a backup level."
          );
        } catch {
          loadLevelIntoPlan(
            SAMPLE_LEVEL,
            "sample",
            "Couldn't reach the server, so we loaded a backup level."
          );
        }
      });

      // ---- PLANNING SCREEN ----
      function loadLevelIntoPlan(level, source, notice) {
        state.level = {
          tasks: level.tasks.map((t) => ({ ...t })),
          pings: level.pings.map((p) => ({ ...p }))
        };
        state.levelSource = source;
        state.levelNotice = notice || "";
        state.plannedOrder = state.level.tasks.map((t) => ({ ...t }));
        state.reviewCache = null;

        const badge = $("plan-source-badge");
        badge.textContent = source === "ai" ? "AI-built" : "Backup level";
        badge.className = `badge ${source === "ai" ? "ai" : "sample"}`;

        const noticeEl = $("plan-notice");
        if (state.levelNotice) {
          noticeEl.textContent = state.levelNotice;
          noticeEl.classList.remove("hidden");
        } else {
          noticeEl.classList.add("hidden");
        }

        const mustMin = state.plannedOrder
          .filter((t) => t.mustDo)
          .reduce((acc, t) => acc + t.minutes, 0);
        const totalMin = state.plannedOrder.reduce((acc, t) => acc + t.minutes, 0);
        $("plan-summary").textContent =
          `${mustMin} min must-do (${totalMin} min total) inside a 360 min evening.`;

        renderPlanList();
        showScreen("plan");
      }

      let dragIndex = -1;
      function renderPlanList() {
        const list = $("plan-list");
        list.innerHTML = "";

        state.plannedOrder.forEach((task, idx) => {
          const li = document.createElement("li");
          li.className = "plan-item";
          li.draggable = true;
          li.dataset.index = String(idx);

          const typeBadge = task.mustDo
            ? `<span class="slip-tag must">★ Must-do</span>`
            : `<span class="slip-tag opt">○ Optional</span>`;

          li.innerHTML = `
            <span class="plan-rank">${idx + 1}</span>
            <div class="plan-meta">
              <div class="plan-title">${escapeHtml(task.title)}</div>
              <div class="plan-sub">
                ${typeBadge}
                <span>${task.minutes} min</span>
                <span>due ${formatClock12(parseTimeToMin(task.deadline))}</span>
              </div>
            </div>
            <div class="plan-arrows">
              <button type="button" class="btn btn-icon move-up" aria-label="Move ${escapeHtml(task.title)} up" ${idx === 0 ? "disabled" : ""}>▲</button>
              <button type="button" class="btn btn-icon move-down" aria-label="Move ${escapeHtml(task.title)} down" ${idx === state.plannedOrder.length - 1 ? "disabled" : ""}>▼</button>
            </div>
          `;

          li.querySelector(".move-up").addEventListener("click", () => moveTask(idx, idx - 1));
          li.querySelector(".move-down").addEventListener("click", () => moveTask(idx, idx + 1));

          li.addEventListener("dragstart", () => {
            dragIndex = idx;
            li.classList.add("dragging");
          });
          li.addEventListener("dragend", () => {
            dragIndex = -1;
            li.classList.remove("dragging");
          });
          li.addEventListener("dragover", (e) => {
            e.preventDefault();
          });
          li.addEventListener("drop", (e) => {
            e.preventDefault();
            if (dragIndex !== -1 && dragIndex !== idx) {
              moveTask(dragIndex, idx);
            }
          });

          list.appendChild(li);
        });
      }

      function moveTask(from, to) {
        if (to < 0 || to >= state.plannedOrder.length) return;
        const [item] = state.plannedOrder.splice(from, 1);
        state.plannedOrder.splice(to, 0, item);
        renderPlanList();
      }

      $("btn-back-start").addEventListener("click", () => showScreen("start"));
      $("btn-start-play").addEventListener("click", startRun);

      // ---- PLAYING LOOP ----
      function startRun() {
        state.clockMin = DAY_START;
        state.energy = 100;
        state.tasks = state.plannedOrder.map((t) => ({
          ...t,
          deadlineMin: parseTimeToMin(t.deadline),
          progress: 0,
          done: false,
          late: false,
          lateNotified: false
        }));
        state.pings = state.level.pings
          .map((p) => ({
            ...p,
            atMin: parseTimeToMin(p.at),
            status: "pending", // pending | active | replied | ignored | expired | missed_silent
            remaining: PING_WAIT_MIN
          }))
          .sort((a, b) => a.atMin - b.atMin);

        state.activeTaskId = null;
        state.activePingIndex = -1;
        state.silenced = false;
        state.paused = false;
        state.urgentHandled = false;
        state.urgentMissed = false;
        state.log = [];
        state.lastSkyStage = "afternoon";
        state.lowEnergyWarned = false;
        state.focusTask = null;
        state.focusMin = 0;
        state.reviewCache = null;

        const playBadge = $("play-source-badge");
        playBadge.textContent = state.levelSource === "ai" ? "AI-built" : "Backup level";
        playBadge.className = `badge ${state.levelSource === "ai" ? "ai" : "sample"}`;

        $("btn-silence").setAttribute("aria-pressed", "false");
        $("btn-silence").textContent = "Silence: Off";
        $("pause-overlay").classList.add("hidden");

        setReaction("Pick a paper slip to get moving.");
        renderSlips();
        renderPhone();
        renderHud();
        showScreen("play");

        state.lastTimestamp = performance.now();
        if (state.rafId) cancelAnimationFrame(state.rafId);
        state.rafId = requestAnimationFrame(loop);
      }

      function stopLoop() {
        if (state.rafId) {
          cancelAnimationFrame(state.rafId);
          state.rafId = null;
        }
      }

      function advanceClockBy(gameDelta, isWorking) {
        const remainingDay = DAY_END - state.clockMin;
        const step = Math.min(Math.max(0, gameDelta), remainingDay);
        if (step <= 0) return;

        state.clockMin += step;

        // Work progress & energy drain
        if (isWorking && state.activeTaskId) {
          const task = state.tasks.find((t) => t.id === state.activeTaskId);
          if (task && !task.done) {
            if (state.focusTask !== task.id) { state.focusTask = task.id; state.focusMin = 0; }
            const wasInFocus = state.focusMin >= 45;
            state.focusMin += step;
            const nowInFocus = state.focusMin >= 45;
            if (!wasInFocus && nowInFocus) {
              addLog("deep_focus", task.title);
              setReaction("Deep focus! 25% faster until you switch.");
              playTone(660, 0.12, "triangle", 0.05);
              renderSlips();
            }
            const lowEnergy = state.energy < LOW_ENERGY_THRESHOLD;
            const speed = lowEnergy ? 0.5 : nowInFocus ? 1.25 : 1.0;
            if (lowEnergy && !state.lowEnergyWarned) {
              state.lowEnergyWarned = true;
              setReaction("Reading the same line again...");
            }
            task.progress = Math.min(task.minutes, task.progress + step * speed);
            state.energy = Math.max(0, state.energy - step * ENERGY_DRAIN_PER_MIN);

            if (task.progress >= task.minutes) {
              task.done = true;
              task.late = state.clockMin > task.deadlineMin;
              state.activeTaskId = null;
              state.focusTask = null;
              state.focusMin = 0;
              addLog("finish", task.title);
              setReaction("One less thing.");
              playTone(580, 0.14, "triangle", 0.06);
              renderSlips();
            }
          }
        }

        // Check deadlines passed
        for (const t of state.tasks) {
          if (!t.done && !t.lateNotified && state.clockMin > t.deadlineMin) {
            t.lateNotified = true;
            setReaction("It's late. Half marks if you finish.");
            addLog("deadline_missed", t.title);
            renderSlips();
          }
        }

        // Advance active ping timer
        if (state.activePingIndex !== -1) {
          const ping = state.pings[state.activePingIndex];
          if (ping && ping.status === "active") {
            ping.remaining -= step;
            if (ping.remaining <= 0) {
              ping.status = "expired";
              state.activePingIndex = -1;
              if (ping.urgent) {
                state.urgentMissed = true;
                addLog("urgent_missed", ping.from, true);
                setReaction("That one mattered.");
                playTone(210, 0.22, "sawtooth", 0.04);
              } else {
                addLog("ping_expired", ping.from, false);
              }
              renderPhone();
            }
          }
        }

        // Check newly arriving pings
        for (let i = 0; i < state.pings.length; i += 1) {
          const p = state.pings[i];
          if (p.status === "pending" && state.clockMin >= p.atMin) {
            if (state.silenced) {
              p.status = "missed_silent";
              if (p.urgent) {
                state.urgentMissed = true;
                addLog("urgent_missed", p.from, true);
                setReaction("That one mattered.");
              }
            } else if (state.activePingIndex === -1) {
              p.status = "active";
              p.remaining = PING_WAIT_MIN;
              state.activePingIndex = i;
              if (p.urgent) { navigator.vibrate?.(200); if (!matchMedia("(prefers-reduced-motion: reduce)").matches) document.body.animate([{transform:"translateX(-6px)"},{transform:"translateX(6px)"},{transform:"none"}],{duration:250,iterations:2}); }
              playTone(p.urgent ? 720 : 440, 0.12, p.urgent ? "square" : "sine", 0.04);
              renderPhone();
            }
          }
        }

        if (state.clockMin >= DAY_END) {
          finishRun();
        }
      }

      function loop(now) {
        if (state.screen !== "play") return;
        const dtSec = Math.min(0.25, Math.max(0, (now - state.lastTimestamp) / 1000));
        state.lastTimestamp = now;

        if (!state.paused) {
          const gameDelta = dtSec * GAME_MIN_PER_REAL_SEC;
          advanceClockBy(gameDelta, Boolean(state.activeTaskId));
          renderHud();
          renderActiveSlipProgress();
          renderPingTimer();
        }

        if (state.screen === "play") {
          state.rafId = requestAnimationFrame(loop);
        }
      }

      function renderHud() {
        $("clock-display").textContent = formatClock12(state.clockMin);
        const pct = Math.min(100, Math.max(0, ((state.clockMin - DAY_START) / TOTAL_GAME_MIN) * 100));
        $("clock-progress").style.width = `${pct}%`;

        const skyInfo = getSkyInfo(state.clockMin);
        const skyEl = $("play-sky");
        if (skyInfo.stage !== state.lastSkyStage) {
          state.lastSkyStage = skyInfo.stage;
          skyEl.dataset.stage = skyInfo.stage;
          $("sky-line").textContent = skyInfo.line;
        } else {
          $("sky-line").textContent = skyInfo.line;
        }

        // Orb arc across window
        const orbLeft = 14 + pct * 0.68;
        const orbTop = pct < 55
          ? 16 + pct * 0.85
          : 62 - (pct - 55) * 1.05;
        $("sky-orb").style.left = `${orbLeft}%`;
        $("sky-orb").style.top = `${Math.max(12, Math.min(68, orbTop))}%`;

        // Energy & Mug liquid
        const eRound = Math.round(state.energy);
        $("energy-text").textContent = `${eRound} / 100`;
        const eFill = $("energy-fill");
        eFill.style.width = `${eRound}%`;
        eFill.classList.toggle("low", state.energy < LOW_ENERGY_THRESHOLD);

        const liqHeight = Math.max(0, Math.round((state.energy / 100) * 38));
        const liqY = 19 + (38 - liqHeight);
        $("mug-liquid").setAttribute("y", String(liqY));
        $("mug-liquid").setAttribute("height", String(liqHeight));

        const active = state.tasks.find((t) => t.id === state.activeTaskId);
        const isDeepFocus = active && state.focusTask === active.id && state.focusMin >= 45 && state.energy >= LOW_ENERGY_THRESHOLD;
        let speedHint = "";
        if (active && state.energy < LOW_ENERGY_THRESHOLD) speedHint = " · half speed";
        else if (isDeepFocus) speedHint = " · Deep focus +25%";
        $("active-task-label").textContent = active
          ? `Working: ${active.title}${speedHint}`
          : "Tap a slip to work";

        const pendingCount = state.pings.filter((p) => p.status === "pending").length;
        $("phone-count").textContent = `(${pendingCount} later)`;
      }

      function renderSlips() {
        const container = $("slips-container");
        container.innerHTML = "";

        state.tasks.forEach((task, idx) => {
          const isWorking = task.id === state.activeTaskId;
          const isFocus = isWorking && state.focusTask === task.id && state.focusMin >= 45 && state.energy >= LOW_ENERGY_THRESHOLD;
          const isLate = !task.done && state.clockMin > task.deadlineMin;
          const pct = Math.min(100, Math.round((task.progress / task.minutes) * 100));
          const leftMin = Math.max(0, Math.ceil(task.minutes - task.progress));

          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = [
            "task-slip",
            task.mustDo ? "must" : "opt",
            isWorking ? "working" : "",
            isFocus ? "in-focus" : "",
            task.done ? "done" : "",
            isLate ? "late" : ""
          ].filter(Boolean).join(" ");
          btn.disabled = task.done;
          btn.dataset.taskId = task.id;

          let statusText = `${leftMin}m left`;
          if (task.done) statusText = task.late ? "Done — late (half)" : "Done — on time";
          else if (isLate) statusText = `${leftMin}m left · Late (half)`;
          else if (isFocus) statusText = `${leftMin}m left · Focus +25%`;
          else if (isWorking) statusText = `${leftMin}m left · Working`;

          const focusBadge = isFocus ? `<span class="slip-tag focus">● Focus</span>` : "";

          btn.innerHTML = `
            <div class="slip-top">
              <span class="slip-title">${idx + 1}. ${escapeHtml(task.title)}</span>
              <span class="slip-tags">
                ${focusBadge}
                <span class="slip-tag ${task.mustDo ? "must" : "opt"}">${task.mustDo ? "★ Must-do" : "○ Optional"}</span>
              </span>
            </div>
            <div class="slip-meta">
              <span>due ${formatClock12(task.deadlineMin)}</span>
              <span class="slip-status">${statusText}</span>
            </div>
            <div class="pencil-track" aria-hidden="true">
              <div class="pencil-fill" style="width:${pct}%;"></div>
            </div>
          `;

          btn.addEventListener("click", () => selectTask(task.id));
          container.appendChild(btn);
        });
      }

      function renderActiveSlipProgress() {
        if (!state.activeTaskId) return;
        const task = state.tasks.find((t) => t.id === state.activeTaskId);
        if (!task) return;
        const el = document.querySelector(`.task-slip[data-task-id="${task.id}"]`);
        if (!el) return;
        const pct = Math.min(100, Math.round((task.progress / task.minutes) * 100));
        const leftMin = Math.max(0, Math.ceil(task.minutes - task.progress));
        const isLate = !task.done && state.clockMin > task.deadlineMin;
        const isFocus = state.focusTask === task.id && state.focusMin >= 45 && state.energy >= LOW_ENERGY_THRESHOLD;
        el.classList.toggle("in-focus", isFocus);
        el.querySelector(".pencil-fill").style.width = `${pct}%`;
        const focusLeft = Math.max(0, Math.ceil(45 - state.focusMin));
        if (isLate) {
          el.querySelector(".slip-status").textContent = `${leftMin}m left · Late (half)`;
        } else if (isFocus) {
          el.querySelector(".slip-status").textContent = `${leftMin}m left · Focus +25%`;
        } else if (state.energy >= LOW_ENERGY_THRESHOLD && focusLeft > 0) {
          el.querySelector(".slip-status").textContent = `${leftMin}m left · Working (focus in ${focusLeft}m)`;
        } else {
          el.querySelector(".slip-status").textContent = `${leftMin}m left · Working`;
        }
      }

      function selectTask(taskId) {
        if (state.paused || state.screen !== "play") return;
        const next = state.tasks.find((t) => t.id === taskId);
        if (!next || next.done) return;
        if (state.activeTaskId === taskId) return;

        const prev = state.tasks.find((t) => t.id === state.activeTaskId);
        if (prev && !prev.done) {
          addLog("switch", next.title);
          setReaction("Wait, where was I? (-5m switch)");
          playTone(290, 0.08, "sine", 0.04);
          advanceClockBy(SWITCH_COST, false);
        } else {
          addLog("work", next.title);
          playTone(420, 0.06, "sine", 0.04);
        }

        if (state.screen !== "play") return;
        state.activeTaskId = taskId;
        state.focusTask = taskId;
        state.focusMin = 0;
        renderSlips();
        renderHud();
      }

      // Break button
      $("btn-break").addEventListener("click", () => {
        if (state.paused || state.screen !== "play") return;
        state.focusMin = 0;
        state.focusTask = null;
        state.activeTaskId = null;
        state.energy = Math.min(100, state.energy + BREAK_ENERGY);
        state.lowEnergyWarned = false;
        addLog("break", "30m break");
        setReaction("Water, stretch, back.");
        playTone(500, 0.12, "triangle", 0.05);
        advanceClockBy(BREAK_MIN, false);
        if (state.screen === "play") {
          renderSlips();
          renderPhone();
          renderHud();
        }
      });

      // Silence toggle
      $("btn-silence").addEventListener("click", () => {
        if (state.screen !== "play") return;
        state.silenced = !state.silenced;
        const btn = $("btn-silence");
        btn.setAttribute("aria-pressed", String(state.silenced));
        btn.textContent = state.silenced ? "Silence: On" : "Silence: Off";
        addLog(state.silenced ? "silence_on" : "silence_off");
        if (state.silenced) {
          setReaction("Quiet. Suspiciously quiet.");
        } else {
          setReaction("Phone back on.");
        }
        renderPhone();
      });

      function renderPhone() {
        const screen = $("phone-screen");
        if (state.silenced) {
          screen.innerHTML = `<p class="phone-idle">Silenced. No pings shown (urgent ones still count as missed if they arrive).</p>`;
          return;
        }
        if (state.activePingIndex === -1) {
          screen.innerHTML = `<p class="phone-idle">No pings right now.</p>`;
          return;
        }
        const p = state.pings[state.activePingIndex];
        const pct = Math.max(0, Math.min(100, (p.remaining / PING_WAIT_MIN) * 100));
        screen.innerHTML = `
          <div class="ping-card ${p.urgent ? "urgent" : ""}">
            <div class="ping-header">
              <span>${escapeHtml(p.from)}</span>
              ${p.urgent ? `<span class="badge alert">▲ Urgent</span>` : `<span>Ping</span>`}
            </div>
            <p class="ping-text">${escapeHtml(p.text)}</p>
            <div class="ping-timer" aria-hidden="true">
              <div id="ping-timer-fill" class="ping-timer-fill" style="width:${pct}%;"></div>
            </div>
            <div class="ping-actions">
              <button id="btn-reply" type="button" class="btn btn-primary btn-small">Reply (-15m)</button>
              <button id="btn-ignore" type="button" class="btn btn-small">Ignore (-5m)</button>
            </div>
          </div>
        `;
        $("btn-reply").addEventListener("click", () => handlePing("reply"));
        $("btn-ignore").addEventListener("click", () => handlePing("ignore"));
      }

      function renderPingTimer() {
        if (state.silenced || state.activePingIndex === -1) return;
        const fill = $("ping-timer-fill");
        if (!fill) return;
        const p = state.pings[state.activePingIndex];
        const pct = Math.max(0, Math.min(100, (p.remaining / PING_WAIT_MIN) * 100));
        fill.style.width = `${pct}%`;
      }

      function handlePing(choice) {
        if (state.activePingIndex === -1 || state.paused) return;
        const p = state.pings[state.activePingIndex];
        state.activePingIndex = -1;

        if (choice === "reply") {
          p.status = "replied";
          if (p.urgent) state.urgentHandled = true;
          addLog("reply", p.from, p.urgent);
          state.focusMin = 0;
          setReaction(p.urgent ? "Good catch on the urgent ping." : "Replied. Back to it.");
          playTone(540, 0.08, "sine", 0.05);
          advanceClockBy(REPLY_COST, false);
        } else {
          p.status = "ignored";
          if (p.urgent) {
            state.urgentMissed = true;
            addLog("urgent_missed", p.from, true);
            setReaction("That one mattered.");
            playTone(210, 0.2, "sawtooth", 0.04);
          } else {
            addLog("ignore", p.from, false);
            setReaction("Ignored (-5m focus).");
          }
          advanceClockBy(IGNORE_COST, false);
        }

        if (state.screen === "play") {
          renderPhone();
          renderHud();
        }
      }

      // Sound toggle
      $("btn-sound").addEventListener("click", () => {
        state.soundOn = !state.soundOn;
        const btn = $("btn-sound");
        btn.setAttribute("aria-pressed", String(state.soundOn));
        btn.textContent = state.soundOn ? "Sound: On" : "Sound: Off";
        if (state.soundOn) playTone(520, 0.08, "sine", 0.04);
      });

      // Pause / resume + visibilitychange
      function setPaused(paused, reason = "Take a breath. Your evening is waiting.") {
        if (state.screen !== "play") return;
        state.paused = paused;
        $("pause-reason").textContent = reason;
        $("pause-overlay").classList.toggle("hidden", !paused);
        if (!paused) state.lastTimestamp = performance.now();
      }

      $("btn-pause").addEventListener("click", () => setPaused(true));
      $("btn-resume").addEventListener("click", () => setPaused(false));

      document.addEventListener("visibilitychange", () => {
        if (document.hidden && state.screen === "play" && !state.paused) {
          setPaused(true, "Paused while this tab was hidden.");
        }
      });

      // Keyboard shortcuts
      document.addEventListener("keydown", (e) => {
        if (state.screen !== "play" || state.paused) return;
        if (e.target.tagName === "TEXTAREA" || e.target.tagName === "INPUT") return;
        const key = e.key.toLowerCase();
        if (key >= "1" && key <= "6") {
          const idx = Number(key) - 1;
          if (state.tasks[idx]) selectTask(state.tasks[idx].id);
        } else if (key === "b") {
          $("btn-break").click();
        } else if (key === "s") {
          $("btn-silence").click();
        }
      });

      // ---- SCORING & RESULT ----
      function computeScore() {
        const mustTasks = state.tasks.filter((t) => t.mustDo);
        const optTasks = state.tasks.filter((t) => !t.mustDo);

        const mustMax = optTasks.length === 0 ? 80 : 60;
        const optMax = optTasks.length === 0 ? 0 : 20;

        let mustEarned = 0;
        if (mustTasks.length > 0) {
          const each = mustMax / mustTasks.length;
          for (const t of mustTasks) {
            if (t.done) mustEarned += t.late ? each * 0.5 : each;
          }
        }

        let optEarned = 0;
        if (optTasks.length > 0) {
          const each = optMax / optTasks.length;
          for (const t of optTasks) {
            if (t.done) optEarned += t.late ? each * 0.5 : each;
          }
        }

        const energyPts = (Math.max(0, Math.min(100, state.energy)) / 100) * 10;
        const urgentPts = state.urgentHandled ? 10 : 0;

        const total = Math.max(0, Math.min(100, Math.round(mustEarned + optEarned + energyPts + urgentPts)));

        return {
          total,
          mustEarned: Math.round(mustEarned),
          mustMax,
          optEarned: Math.round(optEarned),
          optMax,
          energyPts: Math.round(energyPts),
          urgentPts
        };
      }

      function getEnding(score) {
        if (score >= 85) return { title: "Calm finisher", msg: "You picked well and still had energy left." };
        if (score >= 60) return { title: "Made it", msg: "Messy in places, but what mattered got done." };
        if (score >= 35) return { title: "Close call", msg: "Try doing the earliest must-do first." };
        return { title: "Long night", msg: "Tonight got away. Replay with a new order." };
      }

      function showExtras(score) {
        let best = 0;
        try { best = Number(localStorage.getItem("dj-best")) || 0; } catch {}
        try { localStorage.setItem("dj-best", String(Math.max(best, score))); } catch {}
        let box = $("result-extras");
        if (!box) {
          box = document.createElement("div");
          box.id = "result-extras";
          box.className = "result-extras";
          box.innerHTML = '<p style="margin:0;font-weight:700;"></p><button type="button" class="btn btn-small">Copy my result</button>';
          $("result-source-badge").parentElement.after(box);
        }
        box.querySelector("p").textContent = score > best ? "New best!" : "Your best: " + best + "/100";
        const copyBtn = box.querySelector("button");
        copyBtn.textContent = "Copy my result";
        copyBtn.onclick = (e) => {
          navigator.clipboard?.writeText("I scored " + score + "/100 in Deadline Juggler. " + location.origin)
            .then(() => (e.target.textContent = "Copied!"));
        };
      }

      function renderTimeline() {
        const list = $("run-timeline");
        if (!list) return;
        list.innerHTML = "";
        const labels = {
          work: "Started",
          switch: "Switched to",
          finish: "Finished",
          break: "Took a break",
          deep_focus: "Deep focus on",
          reply: "Replied to",
          ignore: "Ignored",
          urgent_missed: "Missed urgent ping",
          ping_expired: "Ping expired",
          deadline_missed: "Deadline passed",
          silence_on: "Phone silenced",
          silence_off: "Phone unsilenced"
        };
        if (state.log.length === 0) {
          list.innerHTML = `<li class="timeline-item"><span class="timeline-time">4:00 PM</span><span>Quiet evening — no actions logged.</span></li>`;
          return;
        }
        state.log.slice(0, 18).forEach((entry) => {
          const li = document.createElement("li");
          li.className = `timeline-item ${entry.action === "urgent_missed" || entry.action === "deadline_missed" ? "alert" : ""}`;
          const verb = labels[entry.action] || entry.action;
          const detail = entry.task ? ` ${entry.task}` : "";
          const urgentTag = entry.urgent && entry.action === "reply" ? " (urgent ✓)" : "";
          li.innerHTML = `<span class="timeline-time">${escapeHtml(entry.time)}</span><span>${escapeHtml(verb + detail + urgentTag)}</span>`;
          list.appendChild(li);
        });
      }

      function finishRun() {
        stopLoop();
        const score = computeScore();
        showExtras(typeof score === "number" ? score : score.total);
        const ending = getEnding(score.total);

        const badge = $("result-source-badge");
        badge.textContent = state.levelSource === "ai" ? "AI-built" : "Backup level";
        badge.className = `badge ${state.levelSource === "ai" ? "ai" : "sample"}`;

        $("final-score").textContent = String(score.total);
        $("ending-title").textContent = ending.title;
        $("ending-msg").textContent = ending.msg;

        const bGrid = $("breakdown-grid");
        bGrid.innerHTML = `
          <div class="breakdown-cell">
            <div class="breakdown-label">Must-do</div>
            <div class="breakdown-val">${score.mustEarned} / ${score.mustMax}</div>
          </div>
          ${score.optMax > 0 ? `
          <div class="breakdown-cell">
            <div class="breakdown-label">Optional</div>
            <div class="breakdown-val">${score.optEarned} / ${score.optMax}</div>
          </div>` : ""}
          <div class="breakdown-cell">
            <div class="breakdown-label">Energy left</div>
            <div class="breakdown-val">${score.energyPts} / 10</div>
          </div>
          <div class="breakdown-cell">
            <div class="breakdown-label">Urgent ping</div>
            <div class="breakdown-val">${score.urgentPts} / 10</div>
          </div>
        `;

        const doneList = $("done-list");
        const slippedList = $("slipped-list");
        doneList.innerHTML = "";
        slippedList.innerHTML = "";

        const done = state.tasks.filter((t) => t.done);
        const slipped = state.tasks.filter((t) => !t.done);

        if (done.length === 0) {
          doneList.innerHTML = `<li>Nothing finished by 10 PM.</li>`;
        } else {
          done.forEach((t) => {
            const li = document.createElement("li");
            li.textContent = `${t.title} (${t.late ? "late, half marks" : "on time"})`;
            doneList.appendChild(li);
          });
        }

        if (slipped.length === 0) {
          slippedList.innerHTML = `<li>Nothing slipped!</li>`;
        } else {
          slipped.forEach((t) => {
            const pct = Math.round((t.progress / t.minutes) * 100);
            const li = document.createElement("li");
            li.textContent = `${t.title} (${pct}% done)`;
            slippedList.appendChild(li);
          });
        }

        renderTimeline();
        showScreen("result");
        fetchReview(score);
      }

      async function fetchReview(score) {
        $("review-loading").classList.remove("hidden");
        $("review-content").classList.add("hidden");
        $("review-notice").classList.add("hidden");
        $("review-badge").textContent = "Thinking…";
        $("review-badge").className = "badge";

        try {
          const resp = await fetch("/api/game", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              mode: "review",
              tasks: state.tasks.map((t) => ({
                id: t.id,
                title: t.title,
                minutes: t.minutes,
                deadline: t.deadline,
                mustDo: t.mustDo,
                done: t.done,
                late: t.late
              })),
              score,
              log: state.log
            })
          });
          const data = await resp.json().catch(() => null);
          if (data && Array.isArray(data.observations)) {
            renderReview(data, data.source === "ai" ? "ai" : "local", data.message || "");
            return;
          }
          renderLocalReviewFallback(score, "Couldn't reach the AI reviewer — showing a quick rule-based recap.");
        } catch {
          renderLocalReviewFallback(score, "Offline or no API server — showing a quick rule-based recap.");
        }
      }

      function renderLocalReviewFallback(score, notice) {
        const switches = state.log.filter((e) => e.action === "switch").length;
        const breaks = state.log.filter((e) => e.action === "break").length;
        const betterOrder = [...state.tasks]
          .sort((a, b) => {
            if (a.mustDo !== b.mustDo) return a.mustDo ? -1 : 1;
            return a.deadlineMin - b.deadlineMin;
          })
          .map((t) => t.id);

        const obs = [
          switches >= 3
            ? `You switched ${switches} times, costing ${switches * 5} game minutes.`
            : `You kept switching low (${switches}), saving focus.`,
          breaks === 0
            ? "You skipped breaks; low energy halves your work speed."
            : `You took ${breaks} break${breaks === 1 ? "" : "s"} to keep your energy up.`,
          state.urgentHandled
            ? "You replied to the urgent ping in time (+10 points)."
            : "The urgent ping got missed this run."
        ];
        const tip = score.total >= 80
          ? "Solid pacing. Protect your energy and watch for urgent pings."
          : "Start with the earliest must-do before touching optional slips.";

        renderReview({ observations: obs, betterOrder, tip }, "local", notice);
      }

      function renderReview(review, source, notice) {
        $("review-loading").classList.add("hidden");
        $("review-content").classList.remove("hidden");

        const badge = $("review-badge");
        badge.textContent = source === "ai" ? "AI review" : "Rule-based recap";
        badge.className = `badge ${source === "ai" ? "ai" : "sample"}`;

        const noticeEl = $("review-notice");
        if (notice) {
          noticeEl.textContent = notice;
          noticeEl.classList.remove("hidden");
        } else {
          noticeEl.classList.add("hidden");
        }

        const obsEl = $("review-obs");
        obsEl.innerHTML = "";
        (review.observations || []).slice(0, 3).forEach((line) => {
          const li = document.createElement("li");
          li.textContent = line;
          obsEl.appendChild(li);
        });

        const orderEl = $("review-order");
        orderEl.innerHTML = "";
        const map = new Map(state.tasks.map((t) => [t.id, t.title]));
        const orderIds = Array.isArray(review.betterOrder) && review.betterOrder.length > 0
          ? review.betterOrder
          : state.tasks.map((t) => t.id);

        orderIds.forEach((id, i) => {
          const title = map.get(id);
          if (!title) return;
          const chip = document.createElement("span");
          chip.className = "order-chip";
          chip.textContent = `${i + 1}. ${title}`;
          orderEl.appendChild(chip);
        });

        $("review-tip").textContent = review.tip || "";
      }

      // Replay (zero AI calls!) and New evening
      $("btn-replay").addEventListener("click", () => {
        if (!state.level) {
          showScreen("start");
          return;
        }
        loadLevelIntoPlan(
          state.level,
          state.levelSource,
          "Replaying the exact same evening — no new AI call used."
        );
      });

      $("btn-new").addEventListener("click", () => {
        plateInput.value = "";
        charCount.textContent = "0 / 500";
        startMsg.classList.add("hidden");
        showScreen("start");
      });
    })();
