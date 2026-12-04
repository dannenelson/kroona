// Testbutiken (brief 104): en påhittad butik för att prova Kroonas köp, retur och
// provision. Ingen server och inget ramverk. Produkterna kommer från
// products.json (byggs ur testbutiken-v5.csv), konfigurationen från config.js.
//
// OBS: Testbutikens nyckel ligger öppet i config.js, eftersom sidan saknar server.
// Det godtas bara för en påhittad organisation (nyckeln börjar med kr_test_).
// En riktig butik rapporterar ALLTID köp och returer server-side, så att nyckeln
// aldrig når webbläsaren.

/* global TESTBUTIK */
(function () {
  "use strict";

  var VAT = 1.25; // Priserna i filen är inklusive 25 % moms.
  var CID_KEY = "testbutik.cid";
  var ORDERS_KEY = "testbutik.orders";
  var CID_DAYS = 30;

  // --- Lagring ------------------------------------------------------------------
  function read(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }
  function write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      /* privat läge: köpet fungerar ändå, men sparas inte */
    }
  }

  // Klicket: cid ur adressen sparas i 30 dagar. Senaste klick vinner, så ett nytt
  // cid skriver över det gamla.
  function captureCid() {
    var cid = new URLSearchParams(location.search).get("cid");
    if (cid && /^kr_[a-z0-9]{12}$/.test(cid)) {
      write(CID_KEY, { cid: cid, expires: Date.now() + CID_DAYS * 24 * 3600 * 1000 });
    }
  }
  function currentCid() {
    var saved = read(CID_KEY, null);
    if (!saved || !saved.cid || saved.expires < Date.now()) return null;
    return saved.cid;
  }

  function orders() {
    return read(ORDERS_KEY, []);
  }
  function saveOrders(list) {
    write(ORDERS_KEY, list);
  }

  // --- Belopp -------------------------------------------------------------------
  function exVat(minorInclVat) {
    return Math.round(minorInclVat / VAT);
  }
  function kr(minor) {
    return (minor / 100).toLocaleString("sv-SE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " kr";
  }

  // --- API ----------------------------------------------------------------------
  function call(path, body) {
    return fetch(TESTBUTIK.conversionUrl + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + TESTBUTIK.key },
      body: JSON.stringify(body),
    })
      .then(function (res) {
        return res
          .json()
          .catch(function () {
            return {};
          })
          .then(function (data) {
            return { http: res.status, data: data };
          });
      })
      .catch(function (e) {
        return { http: 0, data: { error: "nätverksfel: " + e.message } };
      });
  }

  var REASONS = {
    bad_key: "fel nyckel",
    unknown_click: "okänt klick",
    wrong_organization: "klicket hör till en annan butik",
    click_expired: "klicket är äldre än 30 dagar",
    duplicate_order: "ordern är redan rapporterad",
    invalid_payload: "ogiltiga uppgifter",
    unknown_order: "okänd order",
    not_returnable: "kan inte returneras (returperioden är slut eller köpet är inte Pending)",
    return_exceeds_value: "returen är större än det som finns kvar",
    duplicate_return: "returen är redan rapporterad",
  };

  function describe(result) {
    var d = result.data || {};
    if (result.http >= 200 && result.http < 300) {
      var text = "Godkänt av Kroona (HTTP " + result.http + ")\nStatus: " + d.status + "\nProvision: " + kr(d.commission_minor || 0);
      if (typeof d.returned_minor === "number") text += "\nReturnerat totalt (exkl. moms): " + kr(d.returned_minor);
      return { ok: true, text: text };
    }
    var reason = d.error || "okänt fel";
    return { ok: false, text: "Avvisat av Kroona (HTTP " + result.http + ")\nOrsak: " + reason + (REASONS[reason] ? " – " + REASONS[reason] : "") };
  }

  function show(el, outcome) {
    el.className = "result " + (outcome.ok ? "ok" : "bad");
    el.textContent = outcome.text;
    el.hidden = false;
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "text") node.textContent = attrs[k];
      else node.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) {
      node.appendChild(c);
    });
    return node;
  }

  function loadProducts() {
    return fetch("/products.json", { cache: "no-cache" }).then(function (r) {
      return r.json();
    });
  }

  // --- Sidor ----------------------------------------------------------------------
  function home() {
    var grid = document.getElementById("grid");
    loadProducts().then(function (products) {
      products.forEach(function (p) {
        var img = el("img", { src: p.image, alt: "", loading: "lazy" });
        var info = el("div", { text: p.name }, [el("strong", { text: kr(p.price_minor) })]);
        grid.appendChild(el("a", { class: "item", href: "/p/" + encodeURIComponent(p.id) + location.search }, [img, info]));
      });
    });
  }

  function product() {
    var id = decodeURIComponent(location.pathname.split("/").filter(Boolean).pop() || "");
    var root = document.getElementById("product");
    loadProducts().then(function (products) {
      var p = products.find(function (x) {
        return x.id === id;
      });
      if (!p) {
        root.appendChild(el("p", { text: "Produkten finns inte i Testbutiken." }));
        return;
      }
      document.title = p.name + " – Testbutik";
      var value = exVat(p.price_minor);
      var shipping = exVat(p.shipping_minor);
      var cid = currentCid();
      var result = el("div", { class: "result" });
      result.hidden = true;
      var buy = el("button", { type: "button", text: "Köp" });

      root.appendChild(el("img", { src: p.image, alt: p.name }));
      root.appendChild(el("h1", { text: p.name }));
      root.appendChild(
        el("div", { class: "rows" }, [
          el("div", { class: "row" }, [el("span", { text: "Pris (inkl. moms)" }), el("span", { text: kr(p.price_minor) })]),
          el("div", { class: "row" }, [el("span", { text: "Frakt (inkl. moms)" }), el("span", { text: kr(p.shipping_minor) })]),
          el("div", { class: "row kroona" }, [
            el("span", { text: "Rapporteras till Kroona: värde exkl. moms" }),
            el("span", { text: kr(value) }),
          ]),
        ]),
      );
      root.appendChild(
        el("p", {
          class: "notice",
          text: cid
            ? "Klick från Kroona: " + cid + ". Köpet rapporteras till Kroona."
            : "Inget klick från Kroona. Köpet går att göra, men inget rapporteras till Kroona.",
        }),
      );
      root.appendChild(buy);
      root.appendChild(result);

      buy.addEventListener("click", function () {
        buy.disabled = true;
        var order = {
          order_id: "TB-" + Date.now(),
          product_id: p.id,
          name: p.name,
          price_minor: p.price_minor,
          value_minor: value,
          shipping_minor: shipping,
          cid: cid,
          created_at: new Date().toISOString(),
          responses: [],
        };
        var done = function (outcome) {
          order.responses.push(outcome.text);
          saveOrders([order].concat(orders()));
          show(result, { ok: outcome.ok, text: "Order " + order.order_id + "\n" + outcome.text });
          buy.disabled = false;
        };
        if (!cid) {
          done({ ok: true, text: "Köpt. Inget rapporterades till Kroona (inget klick)." });
          return;
        }
        call("", {
          click_id: cid,
          order_id: order.order_id,
          value_minor: value,
          shipping_minor: shipping,
          currency: "SEK",
        }).then(function (r) {
          done(describe(r));
        });
      });
    });
  }

  function orderList() {
    var root = document.getElementById("orders");
    var list = orders();
    if (!list.length) {
      root.appendChild(el("p", { class: "notice", text: "Inga ordrar än i den här webbläsaren." }));
      return;
    }
    list.forEach(function (o) {
      var result = el("div", { class: "result" });
      result.hidden = true;
      var full = el("button", { type: "button", class: "secondary", text: "Hel retur" });
      var amount = el("input", { type: "number", min: "1", step: "0.01", placeholder: "kr inkl. moms", "aria-label": "Belopp inkl. moms" });
      var partial = el("button", { type: "button", class: "secondary", text: "Delretur" });
      var again = el("button", { type: "button", class: "secondary", text: "Skicka igen" });
      var buttons = [full, partial, again];
      var reported = !!o.cid;
      if (!reported) buttons.forEach(function (b) { b.disabled = true; });

      function run(promise) {
        buttons.forEach(function (b) { b.disabled = true; });
        promise.then(function (r) {
          show(result, describe(r));
          buttons.forEach(function (b) { b.disabled = false; });
        });
      }
      function returnId() {
        return "R-" + Date.now();
      }

      full.addEventListener("click", function () {
        // Hel retur av det som återstår: hela värdet minus tidigare returer.
        var left = o.value_minor - (o.returned_minor || 0);
        run(
          call("/return", { order_id: o.order_id, return_id: returnId(), amount_minor: left }).then(function (r) {
            if (r.http === 200) {
              o.returned_minor = r.data.returned_minor;
              saveOrders(list);
            }
            return r;
          }),
        );
      });
      partial.addEventListener("click", function () {
        var incl = Math.round(parseFloat(String(amount.value).replace(",", ".")) * 100);
        if (!(incl > 0)) {
          show(result, { ok: false, text: "Ange ett belopp i kronor inklusive moms." });
          return;
        }
        var ex = exVat(incl);
        run(
          call("/return", { order_id: o.order_id, return_id: returnId(), amount_minor: ex }).then(function (r) {
            if (r.http === 200) {
              o.returned_minor = r.data.returned_minor;
              saveOrders(list);
            }
            r.data = r.data || {};
            return { http: r.http, data: r.data, note: ex };
          }),
        );
      });
      again.addEventListener("click", function () {
        // Prov av dubblettregeln: samma order skickas en gång till.
        run(call("", { click_id: o.cid, order_id: o.order_id, value_minor: o.value_minor, shipping_minor: o.shipping_minor, currency: "SEK" }));
      });

      root.appendChild(
        el("div", { class: "order" }, [
          el("h2", { text: o.order_id }),
          el("div", { text: o.name }),
          el("div", {
            class: "meta",
            text:
              kr(o.price_minor) + " inkl. moms · rapporterat värde " + kr(o.value_minor) + " exkl. moms · " +
              (reported ? "klick " + o.cid : "inget klick, inte rapporterad") + " · " + new Date(o.created_at).toLocaleString("sv-SE"),
          }),
          el("div", { class: "meta", text: "Senaste svar vid köpet: " + (o.responses[o.responses.length - 1] || "–").replace(/\n/g, " · ") }),
          el("div", { class: "actions" }, [full, amount, partial, again]),
          result,
        ]),
      );
    });
  }

  captureCid();
  var page = document.body.getAttribute("data-page");
  if (page === "home") home();
  else if (page === "product") product();
  else if (page === "orders") orderList();
})();
