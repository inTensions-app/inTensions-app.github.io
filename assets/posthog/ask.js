// Asks once whether usage may be counted, and loads PostHog only after a yes. The survey's code is loaded only
// when the feedback button is pressed.
(() => {
  const { key, host } = document.currentScript.dataset;
  const version = new URL(document.currentScript.src).search;
  const card = document.getElementById("consent");

  // Cuts the query and the fragment from every page address in an event.
  function bareAddresses(object) {
    for (const [name, value] of Object.entries(object)) {
      if (name.endsWith("ph_keyword")) delete object[name];
      else if (typeof value === "string" && /url|referrer/i.test(name)) object[name] = value.split(/[?#]/)[0];
      else if (value && typeof value === "object") bareAddresses(value);
    }
  }

  function start() {
    if (window.posthog) {
      if (posthog.has_opted_out_capturing()) posthog.opt_in_capturing();
      return;
    }
    const script = document.createElement("script");
    script.src = "/assets/posthog/posthog.js" + version;
    script.onerror = () => console.error("Usage statistics could not load.");
    script.onload = () => {
      posthog.init(key, {
        api_host: host,
        ui_host: "https://us.posthog.com",
        person_profiles: "identified_only",
        persistence: "localStorage",
        save_referrer: false,
        save_campaign_params: false,
        capture_pageview: true,
        capture_pageleave: true,
        // Everything PostHog can gather or load by itself is off.
        autocapture: false,
        rageclick: false,
        capture_dead_clicks: false,
        capture_heatmaps: false,
        capture_performance: false,
        capture_exceptions: false,
        disable_session_recording: true,
        disable_surveys: true,
        disable_product_tours: true,
        disable_conversations: true,
        disable_web_experiments: true,
        disable_external_dependency_loading: true,
        advanced_disable_flags: true,
        remote_config_refresh_interval_ms: 0,
        logs: { captureConsoleLogs: false, beforeSend: () => null },
        before_send: (event) => {
          if (!event || event.event === "$opt_in") return null;
          bareAddresses(event);
          return event;
        },
      });
      // posthog-js keeps an earlier no.
      if (posthog.has_opted_out_capturing()) posthog.opt_in_capturing();
    };
    document.head.append(script);
  }

  card.addEventListener("click", (event) => {
    const choice = event.target.closest("button")?.value;
    if (!choice) return;
    localStorage.statistics = choice;
    if (choice === "yes") start();
    else window.posthog?.opt_out_capturing();
  });
  if (localStorage.statistics === "yes") start();
  else if (localStorage.statistics !== "no") card.showPopover();

  const button = document.querySelector(".bar-feedback");
  if (document.getElementById("survey")) {
    button.addEventListener("click", async (event) => {
      event.preventDefault();
      try {
        (await import("/assets/posthog/survey.js" + version)).default(button.href);
      } catch (error) {
        console.error("The survey could not load.", error);
        location.href = button.href;
      }
    });
  }
})();
