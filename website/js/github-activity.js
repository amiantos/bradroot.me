// Renders the "Stars, Forks & Releases" panel from the activity feed that
// snitch publishes to R2: { updated_at, events: [newest first] }, where each
// event is { type: "star" | "fork" | "release", repo, repo_url, user,
// user_url, avatar_url, at, url?, tag? }.
(function () {
  var container = document.getElementById("gh-activity-list");
  if (!container) return;

  var FEED_URL = "https://cdn.bradroot.me/activity.json";
  var LOCAL_URL = "activity.json";
  var REFRESH_MS = 5 * 60 * 1000;

  var GLYPHS = { star: "★", fork: "⑂", release: "◆" };
  var MONTHS = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];

  // Feed values end up in href/src, so only let https URLs through.
  function safeUrl(url) {
    return typeof url === "string" && /^https:\/\//.test(url) ? url : null;
  }

  function relativeTime(date) {
    var secs = Math.max(0, (Date.now() - date.getTime()) / 1000);
    if (secs < 60) return "just now";
    if (secs < 3600) return Math.floor(secs / 60) + "m ago";
    if (secs < 86400) return Math.floor(secs / 3600) + "h ago";
    if (secs < 7 * 86400) return Math.floor(secs / 86400) + "d ago";
    var label = MONTHS[date.getMonth()] + " " + date.getDate();
    if (date.getFullYear() !== new Date().getFullYear()) {
      label += ", " + date.getFullYear();
    }
    return label;
  }

  function link(text, url) {
    var href = safeUrl(url);
    if (!href) return document.createTextNode(text);
    var a = document.createElement("a");
    a.href = href;
    a.textContent = text;
    a.target = "_blank";
    a.rel = "noopener";
    return a;
  }

  function renderEvent(ev) {
    var li = document.createElement("li");
    li.className = "gh-activity__item gh-activity__item--" + ev.type;

    var glyph = document.createElement("span");
    glyph.className = "gh-activity__glyph";
    glyph.textContent = GLYPHS[ev.type];
    glyph.setAttribute("aria-hidden", "true");
    li.appendChild(glyph);

    var avatarUrl = safeUrl(ev.avatar_url);
    if (avatarUrl) {
      var img = document.createElement("img");
      img.className = "gh-activity__avatar";
      img.src = avatarUrl + (avatarUrl.indexOf("?") === -1 ? "?" : "&") + "s=40";
      img.alt = "";
      img.width = 20;
      img.height = 20;
      img.loading = "lazy";
      li.appendChild(img);
    }

    var text = document.createElement("span");
    text.className = "gh-activity__text";
    text.appendChild(link(ev.user, ev.user_url));
    if (ev.type === "star") {
      text.appendChild(document.createTextNode(" starred "));
      text.appendChild(link(ev.repo, ev.repo_url));
    } else if (ev.type === "fork") {
      text.appendChild(document.createTextNode(" forked "));
      text.appendChild(link(ev.repo, ev.url || ev.repo_url));
    } else {
      text.appendChild(document.createTextNode(" released "));
      text.appendChild(link(ev.repo + " " + ev.tag, ev.url || ev.repo_url));
    }
    li.appendChild(text);

    var date = new Date(ev.at);
    var time = document.createElement("time");
    time.className = "gh-activity__time";
    time.dateTime = ev.at;
    time.title = date.toLocaleString();
    time.textContent = relativeTime(date);
    li.appendChild(time);

    return li;
  }

  function render(events) {
    var scrollTop = container.scrollTop;
    container.textContent = "";
    if (events.length === 0) {
      var empty = document.createElement("li");
      empty.className = "gh-activity__empty";
      empty.textContent = "No recent activity";
      container.appendChild(empty);
      return;
    }
    for (var i = 0; i < events.length; i++) {
      container.appendChild(renderEvent(events[i]));
    }
    container.scrollTop = scrollTop;
  }

  function fetchJson(url) {
    return fetch(url).then(function (res) {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json();
    });
  }

  function fetchAndRender() {
    fetchJson(FEED_URL + "?t=" + Date.now())
      .catch(function () {
        return fetchJson(LOCAL_URL);
      })
      .then(function (feed) {
        var events = (feed.events || []).filter(function (ev) {
          return (
            ev && GLYPHS[ev.type] && ev.user && ev.repo &&
            !isNaN(Date.parse(ev.at))
          );
        });
        render(events);
      })
      .catch(function () {
        // Keep whatever is on screen; retry on the next interval.
      });
  }

  fetchAndRender();
  setInterval(fetchAndRender, REFRESH_MS);
})();
