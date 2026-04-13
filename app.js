const SUPABASE_URL = "https://wtfrvnrikjmbmiyljtec.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Ind0ZnJ2bnJpa2ptYm1peWxqdGVjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUwMzExODQsImV4cCI6MjA5MDYwNzE4NH0.wFZqLC6iKdniaMkxdrbG6BaMfJsQhRHTNqkmN-3i-AI";

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});

let cachedFilms = [];
let myListSet = new Set(JSON.parse(localStorage.getItem("myListTitles") || "[]"));

const fallbackFilms = [
  { title: "Urban Legend", category: "Popular", poster_url: "https://images.unsplash.com/photo-1489599099827-2e6bad219ff7?w=500" },
  { title: "Deep Ocean", category: "Popular", poster_url: "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=500" },
  { title: "Red Horizon", category: "Action", poster_url: "https://images.unsplash.com/photo-1544746848-0081b9f54875?w=500" },
  { title: "Quiet City", category: "Drama", poster_url: "https://images.unsplash.com/photo-1571171638498-39032f1e609e?w=500" },
  { title: "Night Pulse", category: "Sci-Fi", poster_url: "https://images.unsplash.com/photo-1478720568477-152d9b164e26?w=500" },
  { title: "Behind The Lens", category: "Documentary", poster_url: "https://images.unsplash.com/photo-1592081261853-8e7f0ff5a982?w=500" }
];

function getPage() {
  return document.body.dataset.page || "";
}

function getEmailProviderUrl(email) {
  const domain = (email.split("@")[1] || "").toLowerCase();
  if (domain.includes("gmail")) return "https://mail.google.com";
  if (domain.includes("outlook") || domain.includes("hotmail") || domain.includes("live")) return "https://outlook.live.com/mail/";
  if (domain.includes("yahoo")) return "https://mail.yahoo.com";
  return "https://mail.google.com";
}

async function captureEmailLead(email, source = "signup") {
  const { error } = await supabaseClient.from("email_leads").upsert(
    { email, source, updated_at: new Date().toISOString() },
    { onConflict: "email" }
  );
  return error ? `Could not save email lead: ${error.message}` : null;
}

async function sendEmailLink(email, source = "signup") {
  // Do not block login if lead capture fails.
  const leadWarning = await captureEmailLead(email, source);
  localStorage.setItem("pendingEmail", email);
  const redirectTo = `${window.location.origin}${window.location.pathname.replace(/[^/]+$/, "signup-plan.html")}`;

  const { error } = await supabaseClient.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: redirectTo }
  });
  if (error) throw error;
  return { leadWarning };
}

async function requireAuth() {
  const { data } = await supabaseClient.auth.getSession();
  if (!data.session) {
    window.location.href = "home.html";
    return null;
  }
  return data.session;
}

function wireAuthForms() {
  const forms = document.querySelectorAll("[data-auth-form]");
  forms.forEach((form) => {
    const emailInput = form.querySelector("input[type='email']");
    const msg = form.querySelector("[data-msg]");
    const submitBtn = form.querySelector("button[type='submit']");
    const baseBtnText = submitBtn ? submitBtn.textContent : "Send Link";
    let timerId = null;

    const getCooldownKey = () => `otpCooldown:${(emailInput?.value || "").trim().toLowerCase()}`;
    const getCooldownSuccessKey = () => `otpCooldownSuccess:${(emailInput?.value || "").trim().toLowerCase()}`;
    const remainingSeconds = () => {
      const key = getCooldownKey();
      const okKey = getCooldownSuccessKey();
      if (!key.endsWith(":") && localStorage.getItem(okKey) === "1") {
        const lastSentMs = Number(localStorage.getItem(key) || "0");
        return Math.max(0, Math.ceil((65000 - (Date.now() - lastSentMs)) / 1000));
      }
      return 0;
    };

    const stopTimer = () => {
      if (timerId) {
        clearInterval(timerId);
        timerId = null;
      }
    };

    const renderCooldown = () => {
      if (!submitBtn) return;
      const remain = remainingSeconds();
      if (remain > 0) {
        submitBtn.disabled = true;
        submitBtn.textContent = `Resend in ${remain}s`;
        msg.textContent = `Please wait ${remain}s before requesting another email link.`;
      } else {
        submitBtn.disabled = false;
        submitBtn.textContent = baseBtnText;
      }
    };

    const startTimer = () => {
      stopTimer();
      renderCooldown();
      timerId = setInterval(() => {
        renderCooldown();
        if (remainingSeconds() <= 0) stopTimer();
      }, 1000);
    };

    if (emailInput) {
      emailInput.addEventListener("input", () => {
        renderCooldown();
      });
      emailInput.addEventListener("blur", () => {
        if (remainingSeconds() > 0) startTimer();
      });
    }

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = (emailInput.value || "").trim();
      if (!email) return;

      const cooldownKey = `otpCooldown:${email.toLowerCase()}`;
      const cooldownOkKey = `otpCooldownSuccess:${email.toLowerCase()}`;
      const lastSentMs = Number(localStorage.getItem(cooldownKey) || "0");
      const nowMs = Date.now();
      const waitSeconds = Math.ceil((65000 - (nowMs - lastSentMs)) / 1000);
      const hadSuccessfulSend = localStorage.getItem(cooldownOkKey) === "1";
      if (hadSuccessfulSend && waitSeconds > 0) {
        msg.textContent = `Please wait ${waitSeconds}s before requesting another email link.`;
        startTimer();
        return;
      }

      if (submitBtn) submitBtn.disabled = true;
      msg.textContent = "Sending secure email link...";
      try {
        const result = await sendEmailLink(email, form.dataset.authForm || "signup");
        localStorage.setItem(cooldownKey, String(Date.now()));
        localStorage.setItem(cooldownOkKey, "1");
        startTimer();
        msg.textContent = result?.leadWarning
          ? `Email link sent. Check your inbox. (${result.leadWarning})`
          : "Email link sent. Check your inbox.";
        window.location.href = "signup-verify.html";
      } catch (err) {
        const message = (err && err.message) ? err.message : "Failed to send link.";
        if (message.toLowerCase().includes("rate limit")) {
          localStorage.removeItem(cooldownOkKey);
          msg.textContent = "Too many requests. Please wait about 60 seconds, then try again.";
        } else {
          localStorage.removeItem(cooldownOkKey);
          msg.textContent = message;
        }
      } finally {
        if (remainingSeconds() <= 0 && submitBtn) submitBtn.disabled = false;
      }
    });
  });
}

function wireVerifyPage() {
  const email = localStorage.getItem("pendingEmail") || "";
  const emailRef = document.querySelector("[data-pending-email]");
  const openInbox = document.querySelector("[data-open-inbox]");
  const resend = document.querySelector("[data-resend]");
  const msg = document.querySelector("[data-msg]");

  if (emailRef) emailRef.textContent = email || "your email";
  if (openInbox) openInbox.href = getEmailProviderUrl(email);
  if (resend) {
    resend.addEventListener("click", async () => {
      if (!email) return;
      msg.textContent = "Resending link...";
      try {
        await sendEmailLink(email, "resend");
        msg.textContent = "New link sent.";
      } catch (err) {
        msg.textContent = err.message || "Could not resend.";
      }
    });
  }
}

async function wirePlanPage() {
  const session = await requireAuth();
  if (!session) return;

  const cards = document.querySelectorAll(".plan-card");
  const continueBtn = document.querySelector("[data-plan-continue]");
  const msg = document.querySelector("[data-msg]");
  let selectedPlan = "";

  cards.forEach((card) => {
    card.addEventListener("click", () => {
      cards.forEach((c) => c.classList.remove("selected"));
      card.classList.add("selected");
      selectedPlan = card.dataset.plan;
    });
  });

  continueBtn.addEventListener("click", async () => {
    if (!selectedPlan) {
      msg.textContent = "Please choose a plan first.";
      return;
    }
    localStorage.setItem("selectedPlan", selectedPlan);
    msg.textContent = "Saving your plan...";
    const { error } = await supabaseClient.from("user_profiles").upsert(
      { user_id: session.user.id, email: session.user.email, plan: selectedPlan },
      { onConflict: "user_id" }
    );
    if (error) {
      msg.textContent = error.message;
      return;
    }
    window.location.href = "dashboard.html";
  });
}

function movieCardTemplate(movie) {
  const title = movie.title || "Untitled";
  const poster = movie.poster_url || "https://images.unsplash.com/photo-1489599099827-2e6bad219ff7?w=500";
  const category = movie.category || "Popular";
  const inList = myListSet.has(title);
  return `
    <article class="movie" data-title="${title}" data-poster="${poster}">
      <img src="${poster}" alt="${title}">
      <div class="meta">
        <strong>${title}</strong>
        <div class="muted">${category}</div>
        <div class="movie-actions">
          <button class="mini-btn" data-action="play" data-title="${title}" data-poster="${poster}">Play</button>
          <button class="mini-btn ${inList ? "active" : ""}" data-action="toggle-list" data-title="${title}">
            ${inList ? "In My List" : "+ My List"}
          </button>
        </div>
      </div>
    </article>
  `;
}

function goWatch(title, poster) {
  window.location.href = `watch.html?title=${encodeURIComponent(title)}&poster=${encodeURIComponent(poster || "")}`;
}

function updateMyListStorage() {
  localStorage.setItem("myListTitles", JSON.stringify([...myListSet]));
}

function renderSearchResults(films, container) {
  if (!container) return;
  container.innerHTML = "";
  films.slice(0, 36).forEach((film) => {
    container.insertAdjacentHTML("beforeend", `
      <article class="search-item" data-title="${film.title}" data-poster="${film.poster_url}">
        <img src="${film.poster_url}" alt="${film.title}">
        <p>${film.title}</p>
      </article>
    `);
  });
  container.querySelectorAll(".search-item").forEach((item) => {
    item.addEventListener("click", () => goWatch(item.dataset.title || "", item.dataset.poster || ""));
  });
}

async function getUserProfile(userId) {
  const { data } = await supabaseClient
    .from("user_profiles")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  return data || null;
}

function bindMovieInteractions(scope = document) {
  scope.querySelectorAll("[data-action='play']").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      goWatch(btn.dataset.title || "Featured", btn.dataset.poster || "");
    });
  });

  scope.querySelectorAll("[data-action='toggle-list']").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const title = btn.dataset.title || "";
      if (!title) return;
      if (myListSet.has(title)) myListSet.delete(title);
      else myListSet.add(title);
      updateMyListStorage();
      renderRows(cachedFilms);
    });
  });

  scope.querySelectorAll(".movie").forEach((el) => {
    el.addEventListener("click", () => goWatch(el.dataset.title || "Featured", el.dataset.poster || ""));
  });
}

function renderRows(films) {
  const rows = Array.from(document.querySelectorAll("[data-row]"));
  rows.forEach((row) => { row.innerHTML = ""; });

  rows.forEach((row) => {
    const category = row.dataset.row;
    let source = [];
    if (category === "My List") {
      source = films.filter((film) => myListSet.has(film.title || ""));
    } else {
      source = films.filter((film) => (film.category || "Popular") === category);
    }
    if (!source.length && category !== "My List") source = films.slice(0, 8);
    source.forEach((film) => row.insertAdjacentHTML("beforeend", movieCardTemplate(film)));
  });

  bindMovieInteractions();
}

function wireDashboardNavigation() {
  document.querySelectorAll("[data-scroll]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      const target = document.getElementById(el.dataset.scroll || "");
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });

  const searchOverlay = document.querySelector("[data-search-overlay]");
  const searchInput = document.querySelector("[data-search-input-modal]");
  const searchResults = document.querySelector("[data-search-results]");
  const searchBtns = document.querySelectorAll("[data-search-btn]");
  const closeBtn = document.querySelector("[data-search-close]");
  const suggestBtns = document.querySelectorAll("[data-suggest]");

  const openSearch = () => {
    if (!searchOverlay) return;
    searchOverlay.classList.remove("hidden");
    renderSearchResults(cachedFilms, searchResults);
    searchInput?.focus();
  };
  const closeSearch = () => searchOverlay?.classList.add("hidden");

  searchBtns.forEach((btn) => btn.addEventListener("click", openSearch));
  closeBtn?.addEventListener("click", closeSearch);
  searchOverlay?.addEventListener("click", (e) => {
    if (e.target === searchOverlay) closeSearch();
  });
  if (searchInput) {
    searchInput.addEventListener("input", () => {
      const q = searchInput.value.trim().toLowerCase();
      const filtered = !q ? cachedFilms : cachedFilms.filter((film) => {
        const t = (film.title || "").toLowerCase();
        const c = (film.category || "").toLowerCase();
        return t.includes(q) || c.includes(q);
      });
      renderSearchResults(filtered, searchResults);
    });
  }
  suggestBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const q = (btn.dataset.suggest || "").toLowerCase();
      if (searchInput) searchInput.value = btn.dataset.suggest || "";
      const filtered = cachedFilms.filter((film) => (film.category || "").toLowerCase().includes(q));
      renderSearchResults(filtered, searchResults);
    });
  });

  const noticeBtn = document.querySelector("[data-notice-btn]");
  if (noticeBtn) noticeBtn.addEventListener("click", () => alert("No new notifications right now."));
  const profileBtn = document.querySelector("[data-profile-btn]");
  if (profileBtn) profileBtn.addEventListener("click", () => { window.location.href = "account.html"; });

  document.querySelectorAll("[data-row-left], [data-row-right]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const category = btn.dataset.rowLeft || btn.dataset.rowRight;
      const row = document.querySelector(`[data-row="${category}"]`);
      if (!row) return;
      const amount = btn.dataset.rowRight ? 560 : -560;
      row.scrollBy({ left: amount, behavior: "smooth" });
    });
  });
}

async function wireContentPage() {
  const session = await requireAuth();
  if (!session) return;

  const userEmailTop = document.querySelector("[data-user-email-top]");
  if (userEmailTop) userEmailTop.textContent = session.user.email || "Account";

  let films = fallbackFilms;
  const { data, error } = await supabaseClient.from("films").select("*").order("created_at", { ascending: false }).limit(60);
  if (error) {
    console.error("Films fetch error:", error.message);
  } else if (Array.isArray(data) && data.length) {
    films = data;
  }

  cachedFilms = films;
  renderRows(cachedFilms);
  wireDashboardNavigation();

  document.querySelectorAll("[data-watch-featured], .btn-play").forEach((el) => {
    el.addEventListener("click", () => {
      const title = document.querySelector("[data-watch-featured]")?.dataset.title || "Featured";
      const poster = document.querySelector("[data-watch-featured]")?.dataset.poster || "";
      goWatch(title, poster);
    });
  });

  const heroMyListBtn = document.querySelector(".btn-mylist");
  if (heroMyListBtn) {
    heroMyListBtn.addEventListener("click", () => {
      const title = document.querySelector("[data-watch-featured]")?.dataset.title || "Featured";
      if (myListSet.has(title)) myListSet.delete(title);
      else myListSet.add(title);
      updateMyListStorage();
      heroMyListBtn.innerHTML = myListSet.has(title) ? '<i class="bi bi-check2"></i> In My List' : '<i class="bi bi-plus-lg"></i> My List';
      renderRows(cachedFilms);
    });
  }

  const signOutBtn = document.querySelector("[data-signout]");
  if (signOutBtn) {
    signOutBtn.addEventListener("click", async () => {
      await supabaseClient.auth.signOut();
      window.location.href = "home.html";
    });
  }
}

async function wireAccountPage() {
  const session = await requireAuth();
  if (!session) return;

  const profile = await getUserProfile(session.user.id);
  const emailEl = document.querySelector("[data-account-email]");
  const planEl = document.querySelector("[data-account-plan]");
  const createdEl = document.querySelector("[data-account-created]");
  if (emailEl) emailEl.textContent = session.user.email || "-";
  if (planEl) planEl.textContent = profile?.plan || "No plan selected";
  if (createdEl) createdEl.textContent = session.user.created_at ? new Date(session.user.created_at).toLocaleDateString() : "-";

  const { data: films } = await supabaseClient.from("films").select("title,category").limit(200);
  const total = (films || []).length;
  const categories = new Set((films || []).map((f) => f.category || "Popular"));
  const myListCount = [...myListSet].length;
  const totalEl = document.querySelector("[data-stat-total]");
  const catEl = document.querySelector("[data-stat-categories]");
  const listEl = document.querySelector("[data-stat-mylist]");
  if (totalEl) totalEl.textContent = String(total);
  if (catEl) catEl.textContent = String(categories.size);
  if (listEl) listEl.textContent = String(myListCount);

  const signOutBtn = document.querySelector("[data-signout]");
  if (signOutBtn) {
    signOutBtn.addEventListener("click", async () => {
      await supabaseClient.auth.signOut();
      window.location.href = "home.html";
    });
  }
}

async function wireWatchPage() {
  const session = await requireAuth();
  if (!session) return;

  const params = new URLSearchParams(window.location.search);
  const title = params.get("title") || "Featured Film";
  const poster = params.get("poster") || "https://images.unsplash.com/photo-1489599099827-2e6bad219ff7?w=900";
  const titleEl = document.querySelector("[data-watch-title]");
  const videoEl = document.querySelector("[data-watch-video]");
  const descEl = document.querySelector("[data-watch-description]");
  const genreEl = document.querySelector("[data-watch-genre]");
  const similarGrid = document.querySelector("[data-similar-grid]");
  const watermarkBox = document.querySelector("[data-watermark-overlay]");
  const watermarkText = document.querySelector("[data-watermark-text]");
  const playMainBtn = document.querySelector("[data-play-main]");
  if (titleEl) titleEl.textContent = title;
  if (videoEl) videoEl.poster = poster;
  if (descEl) descEl.textContent = `${title} drops you into a high-stakes world of conflict, loyalty, and cinematic twists.`;
  if (genreEl) genreEl.textContent = "Action, Thriller, Drama";

  if (playMainBtn && videoEl) {
    playMainBtn.addEventListener("click", async () => {
      try { await videoEl.play(); } catch (_err) {}
    });
  }

  if (watermarkBox && watermarkText) {
    const email = session.user.email || "user@u-films";
    const positions = [
      { top: "8%", left: "7%" },
      { top: "12%", left: "68%" },
      { top: "72%", left: "9%" },
      { top: "78%", left: "68%" },
      { top: "44%", left: "40%" }
    ];
    let idx = 0;
    const formatStamp = () => new Date().toLocaleString();
    const updateWatermark = () => {
      const pos = positions[idx % positions.length];
      watermarkBox.style.top = pos.top;
      watermarkBox.style.left = pos.left;
      watermarkText.textContent = `${email} • ${formatStamp()}`;
      idx += 1;
    };
    updateWatermark();
    setInterval(updateWatermark, 8000);
  }

  // Browser limitations prevent reliable recording detection; this is a deterrent warning.
  const warnRecording = () => alert("Security notice: Screen recording is not allowed for this content.");
  window.addEventListener("keydown", (e) => {
    if (e.key === "PrintScreen") warnRecording();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) warnRecording();
  });

  if (!cachedFilms.length) {
    const { data } = await supabaseClient.from("films").select("*").order("created_at", { ascending: false }).limit(30);
    if (Array.isArray(data) && data.length) cachedFilms = data;
  }
  const sourceFilms = cachedFilms.length ? cachedFilms : fallbackFilms;
  if (similarGrid) {
    similarGrid.innerHTML = "";
    sourceFilms
      .filter((film) => (film.title || "") !== title)
      .slice(0, 6)
      .forEach((film) => {
        similarGrid.insertAdjacentHTML("beforeend", `
          <article class="similar-card" data-title="${film.title}" data-poster="${film.poster_url}">
            <img src="${film.poster_url}" alt="${film.title}">
            <div class="similar-info">
              <h4>${film.title}</h4>
              <p class="muted">${film.category || "Popular"}</p>
            </div>
          </article>
        `);
      });
    similarGrid.querySelectorAll(".similar-card").forEach((card) => {
      card.addEventListener("click", () => goWatch(card.dataset.title || "", card.dataset.poster || ""));
    });
  }
}

function wireCommonButtons() {
  const infoBtn = document.querySelector(".btn-info");
  if (infoBtn) {
    infoBtn.addEventListener("click", () => alert("Title info: Skyline Protocol (Action/Thriller)."));
  }
  const navItems = document.querySelectorAll(".nav-item");
  navItems.forEach((item) => item.addEventListener("click", () => {
    navItems.forEach((x) => x.classList.remove("active"));
    item.classList.add("active");
  }));
}

document.addEventListener("DOMContentLoaded", async () => {
  wireAuthForms();
  wireCommonButtons();
  const page = getPage();
  if (page === "verify") wireVerifyPage();
  if (page === "plan") await wirePlanPage();
  if (page === "content") await wireContentPage();
  if (page === "watch") await wireWatchPage();
  if (page === "account") await wireAccountPage();
});
