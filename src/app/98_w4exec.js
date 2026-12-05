/* v2.11.0 · Executive 3D: the executive reading order around the scene (the user's Codex v3.1.4 reference, build 3.1.4-nav-choice-preview.1, sha256 1f039f63…), unchanged. */
/* Executive presentation. Reuse the filtered model and the Three.js report's action routing. */
var exvLayout = (function () {
  var observer;
  var icons = {
    fulfil: '<path d="M9 12l2 2 4-4"/><circle cx="12" cy="12" r="8"/>',
    attain: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".7"/>',
    delta: '<path d="M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4"/>',
    a: '<path d="M3 6h11v11H3zM14 10h4l3 4v3h-7"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
    scene: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/>',
    arrow: '<path d="M7 17 17 7M7 7h10v10"/>'
  };

  function icon(name) {
    return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + icons[name] + '</svg>';
  }

  function hero(M) {
    var issue = M.brief && M.brief.issues[0];
    var status = M.empty ? M.filtered ? (M.why || "Filters exclude all operational rows") : "Awaiting operational data" :
      M.m.fulfil == null ? "Awaiting a fulfillment reading" : xbStatus(M.m.fulfil, M.brief.t, M.brief.on);
    var action = issue ? 'data-tx-reason="' + esc(issue.i) + '"' : M.empty && M.filtered ? 'data-exv-clear' :
      'data-tx-page="' + (M.empty ? 'data' : 'reporting') + '"';
    return '<section class="exv-hero" aria-labelledby="exv-title">' +
      '<span class="exv-beam" aria-hidden="true"></span><div class="exv-eyebrow exv-mast">TAKWEEN <span></span> Commercial operations</div>' +
      '<div class="exv-hero-inner"><div class="exv-head"><p class="exv-eyebrow">Executive brief</p>' +
      '<h2 id="exv-title">Order fulfillment</h2><p class="exv-period">' + esc(periodLabel(M.sl) || "Reporting period pending") + '</p></div>' +
      '<button type="button" class="exv-signal" ' + action + '>' +
      '<span class="exv-eyebrow">' + (issue ? "Largest exception by KG" : "Reporting status") + '</span>' +
      '<strong>' + esc(issue ? issue.prod + " · " + issue.name : status) + '</strong>' +
      '<small>' + esc(issue ? fmtKg(issue.kg) + " KG · Inspect reason" : M.filtered ? "Clear filters" : M.empty ? "Open Data" : "Open report checks") + '</small>' + icon("arrow") +
      '</button></div></section>';
  }

  function setUpMetrics(board, M, cov) {
    var attain = board.querySelector('[data-tx-kpi="attain"]');
    var delta = board.querySelector('[data-tx-kpi="delta"]');
    board.insertBefore(attain, delta);
    board.insertAdjacentHTML("beforeend", txKpi("Shipments", cov.lastA ? fmtKg(M.m.a) : "—",
      cov.lastA ? "Dispatched volume · KG" : "Awaiting dated dispatch rows", "a"));
    var formula = S.settings.formulas && S.settings.formulas.attain;
    if (formula && normF(formula) !== normF(FORM_DEFAULT.attain)) attain.querySelector("small").textContent = "Custom attainment formula";
    if (M.brief && M.brief.recon && cov.lastF && cov.lastA) {
      var gap = document.createElement("small");
      gap.className = "exv-absolute";
      gap.textContent = fmtKg(M.brief.shKg + M.brief.ovKg) + " KG absolute gap";
      delta.insertBefore(gap, delta.querySelector("small"));
    }
    board.classList.add("exv-kpis");
    board.setAttribute("aria-label", "Executive KPIs");
    board.querySelectorAll("[data-tx-kpi]").forEach(function (card) {
      var key = card.getAttribute("data-tx-kpi");
      card.classList.add("exv-kpi", "exv-kpi-" + key);
      card.insertAdjacentHTML("afterbegin", '<span class="exv-metric-icon">' + icon(key) + '</span><span class="exv-card-arrow">' + icon("arrow") + '</span>');
      if (M.empty && M.filtered) {
        card.removeAttribute("data-tx-kpi");
        card.setAttribute("data-exv-clear", "");
      }
      card.querySelector("i").textContent = M.empty ? M.filtered ? "Clear filters" : "Open Data" : key === "delta" ? "Open reasons" : "Open breakdown";
    });
  }

  function productCard(title, badge, value, detail) {
    return '<article class="exv-product"><button type="button" class="exv-product-action">' +
      '<span class="exv-product-head"><span>' + title + '</span><span class="exv-badge">' + badge + '</span></span>' +
      '<strong>' + esc(value) + '</strong><small>' + esc(detail) + '</small><span class="exv-card-arrow">' + icon("arrow") + '</span></button></article>';
  }

  function setUpPortfolio(portfolio, source, M) {
    var products = M.brief ? M.brief.prods : [];
    var orvex = products[0], fish = products[1];
    var trade = M.products.find(function (product) { return product.modeled; });
    if (M.empty && S.mt && S.mt.rows.length && can("view")) {
      var direct = mtStats(mtSlice(M.sl));
      if (direct.ok) trade = {display:direct.okKg > 0 ? "100%" : "—", action:{type:"page", page:"summary"}};
    }
    var present = function (p) { return p && !p.none; };
    var value = function (p) { return present(p) ? fmtPct(p.m.fulfil, 1) : "—"; };
    var detail = function (p) { return present(p) ? "Fulfillment · Daily FC vs dispatch" : "Awaiting product rows in this selection"; };
    portfolio.insertAdjacentHTML("beforeend", '<div class="exv-product-grid">' +
      productCard("Orvex", "Combined", value(orvex), detail(orvex)) +
      productCard("Lumora", "Operational", value(fish), detail(fish)) +
      productCard("Meridian Trade direct", "Modeled", trade ? trade.display : "—", trade ? "Eligible direct sales · 1:1 assumption" : "Awaiting eligible Meridian records") + '</div>');
    var cards = portfolio.querySelectorAll(".exv-product-action");
    cards.forEach(function (card, i) {
      var product = products[i];
      var action = i === 2 && trade ? trade.action : present(product) ? {type:"product", products:[product.p]} :
        M.empty ? txCenter(M).action : {type:"page", page:i === 2 ? "summary" : "reporting"};
      card.addEventListener("click", function () { txAct(action); });
    });
    var orvexCard = cards[0].parentElement;
    if (source) {
      source.querySelector("b").textContent = "Fulfillment by source";
      source.querySelector("small").textContent = orvex.otherShare > 0 ?
        "Combined includes " + fmtPct(orvex.otherShare, 1) + " of forecast with other or missing source tags." : "Combined uses all selected Orvex rows.";
      source.querySelectorAll("button").forEach(function (button, i) {
        var src = orvex.xs[i];
        var name = src.k === "TAKWEEN" ? "TAKWEEN own" : "Trade / imports";
        button.innerHTML = '<span>' + name + '</span><strong>' + esc(src.m && src.m.f > 0 ? fmtPct(src.m.fulfil, 1) : "—") + '</strong>' + icon("arrow");
      });
      orvexCard.appendChild(source);
    } else if (present(orvex)) {
      var note = orvex.xsOn ? "Source filter active. Clear it to compare sources." : "Add item-source tags to compare TAKWEEN own and Trade / imports.";
      orvexCard.insertAdjacentHTML("beforeend", '<p class="exv-source-note">' + esc(note) + '</p>');
    }
  }

  function setUpMotion(app) {
    if (window.IntersectionObserver) {
      var current = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          if (!txPauseState()) entry.target.classList.add("exv-enter");
          current.unobserve(entry.target);
        });
      }, {threshold:0.12});
      observer = current;
      app.querySelectorAll("[data-exv-reveal]").forEach(function (section) { current.observe(section); });
    }
    app.querySelectorAll(".exv-hero,.exv-kpi,.exv-product-action").forEach(function (node) {
      var frame = 0, x = 0, y = 0;
      node.addEventListener("pointermove", function (event) {
        if (event.pointerType !== "mouse" || txPauseState()) return;
        x = event.clientX;
        y = event.clientY;
        if (frame) return;
        frame = requestAnimationFrame(function () {
          frame = 0;
          if (!node.isConnected || txPauseState()) return;
          var rect = node.getBoundingClientRect();
          node.style.setProperty("--exv-x", (x - rect.left) + "px");
          node.style.setProperty("--exv-y", (y - rect.top) + "px");
          node.classList.add("exv-lit");
        });
      });
      node.addEventListener("pointerleave", function () {
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        node.classList.remove("exv-lit");
      });
    });
  }

  var priorRender = renderPage;
  renderPage = function (keep) {
    if (observer) observer.disconnect();
    var page = document.getElementById("page");
    if (page) page.classList.remove("exv-active");
    return priorRender(keep);
  };
  var tab = document.querySelector('#tabs [data-page="exec3d"]');
  if (tab) {
    tab.textContent = "Executive 3D";
    tab.title = "Executive brief and interactive Three.js explorer";
  }

  return function (el, M, cov) {
    var app = el.querySelector(".tx-app");
    var oldHeading = el.querySelector(".pagehead");
    var command = app.querySelector(".tx-command");
    var oldLayout = app.querySelector(".tx-layout");
    var board = app.querySelector(".tx-scoreboard");
    var comparison = board.querySelector(".tx-comparison");
    var dates = app.querySelector(".tx-dates");
    var issueHeading = app.querySelector(".tx-section-title");
    var issues = app.querySelector(".tx-issues");
    var sales = app.querySelector(".tx-sales");
    var source = app.querySelector(".tx-source");
    var scene = app.querySelector(".tx-scene-card");
    var foot = app.querySelector(".tx-foot");

    if (oldHeading) oldHeading.remove();
    el.classList.add("exv-active");
    app.classList.add("exv-app");
    app.insertAdjacentHTML("afterbegin", hero(M));
    command.classList.add("exv-toolbar");
    command.firstElementChild.remove();
    command.insertAdjacentHTML("afterbegin", '<button type="button" class="exv-jump">' + icon("scene") + ' Explore in 3D</button>');
    command.querySelector(".exv-jump").addEventListener("click", function () {
      scene.focus({preventScroll:true});
      scene.scrollIntoView({behavior:txPauseState() ? "auto" : "smooth", block:"start"});
    });

    var compareButton = comparison.querySelector("button");
    compareButton.className = "exv-compare";
    compareButton.replaceChildren(...comparison.querySelectorAll("span,b,small"));
    comparison.remove();
    dates.appendChild(compareButton);
    dates.classList.add("exv-dates");
    dates.setAttribute("role", "group");
    dates.setAttribute("aria-label", "Reporting dates and prior-period comparison");
    setUpMetrics(board, M, cov);
    app.insertBefore(board, oldLayout);
    app.insertBefore(dates, oldLayout);

    oldLayout.insertAdjacentHTML("beforebegin", '<div class="exv-brief-grid" data-exv-reveal>' +
      '<section class="exv-exceptions" aria-labelledby="exv-exceptions"></section>' +
      '<section class="exv-sales" aria-labelledby="exv-sales"><h3 id="exv-sales">Actual sales</h3></section></div>' +
      '<section class="exv-portfolio" aria-labelledby="exv-portfolio" data-exv-reveal>' +
      '<div class="exv-section-head"><h3 id="exv-portfolio">Product fulfillment</h3><span>Operational rates and modeled trade</span></div></section>');
    var exceptions = app.querySelector(".exv-exceptions");
    if (issues) {
      var label = issueHeading.querySelector("h3");
      label.id = "exv-exceptions";
      label.textContent = "Exceptions to act on";
      var commandLink = issueHeading.querySelector("button");
      var commandLabel = document.createElement("span");
      commandLabel.textContent = commandLink.textContent;
      commandLink.replaceChildren(commandLabel);
      commandLink.classList.add("exv-csslink");
      exceptions.appendChild(issueHeading);
      exceptions.appendChild(issues);
    } else {
      exceptions.innerHTML = '<div class="exv-section-head"><h3 id="exv-exceptions">Exceptions to act on</h3></div>' +
        '<button type="button" class="exv-empty" data-tx-page="reporting">Awaiting reason-code analysis ' + icon("arrow") + '</button>';
    }
    if (!sales) {
      // Sales can be reported even when operational data is absent for this selection.
      var report = S.sales.length ? saReport(M.sl, SA_ASOF) : M.sales;
      sales = document.createElement("div");
      sales.className = "tx-sales";
      sales.innerHTML = xbSalesHtml(report);
      if (report.reported) dates.querySelector('[data-tx-page="sales"] b').textContent = dLabel(report.reported, true);
    }
    app.querySelector(".exv-sales").appendChild(sales);
    setUpPortfolio(app.querySelector(".exv-portfolio"), source, M);

    scene.tabIndex = -1;
    scene.setAttribute("data-exv-reveal", "");
    scene.querySelector(".tx-eyebrow").textContent = TX.mode === "products" ? "Connected performance" : "3D explorer";
    scene.querySelector("h3").textContent = TX.mode === "reasons" ? "Reason codes" : TX.mode === "trend" ? "Daily fulfillment" : "Fulfillment by product";
    app.insertBefore(scene, foot);
    foot.insertAdjacentHTML("beforeend", ' <span class="exv-credit">Design references · Skiper UI, VengeanceUI and Animmaster Lib.</span>');
    oldLayout.remove();
    app.querySelectorAll("[data-exv-clear]").forEach(function (button) {
      button.addEventListener("click", function () { txAct({type:"clear"}); });
    });
    setUpMotion(app);
  };
})();

