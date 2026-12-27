// Asks once whether usage may be counted, and loads PostHog only after a yes. The survey's code is loaded only
// when the feedback button is pressed.
(() => {
  const { key, host } = document.currentScript.dataset;
  const version = new URL(document.currentScript.src).search;
  const card = document.getElementById("consent");

  // The only properties that leave the browser. posthog-js copies parts of the address and of the referrer into
  // many others, so whatever is not named here is dropped, and no address keeps its query or fragment.
  const SENT = new Set(`
    token distinct_id $device_id $session_id $window_id $pageview_id $insert_id $time $lib $lib_version
    $is_identified $process_person_profile
    $os $os_version $browser $browser_version $device_type $raw_user_agent $browser_language $timezone
    $screen_width $screen_height $viewport_width $viewport_height
    $current_url $pathname $host $referring_domain
    $session_entry_url $session_entry_pathname $session_entry_host $session_entry_referring_domain
    $prev_pageview_id $prev_pageview_pathname $prev_pageview_duration
    $prev_pageview_max_scroll_percentage $prev_pageview_max_content_percentage
  `.trim().split(/\s+/));
  const bare = (name, value) => (/url|pathname/.test(name) && typeof value === "string" ? value.split(/[?#]/)[0] : value);

  let loading = false;

  function start() {
    if (window.posthog) return run();
    if (loading) return;
    loading = true;
    const script = document.createElement("script");
    script.src = "/assets/posthog/posthog.js" + version;
    script.onerror = () => {
      console.error("Usage statistics could not load.");
      script.remove();
      loading = false;
    };
    // The answer can change while the script downloads.
    script.onload = () => {
      if (localStorage.statistics === "yes") run();
    };
    document.head.append(script);
  }

  function run() {
    if (!posthog.__loaded) {
      posthog.init(key, {
        api_host: host,
        ui_host: "https://us.posthog.com",
        person_profiles: "identified_only",
        persistence: "localStorage",
        save_referrer: false,
        save_campaign_params: false,
        // Masks ad click IDs in the addresses posthog-js keeps in the browser.
        mask_personal_data_properties: true,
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
          // Person properties: the site has no persons.
          delete event.$set;
          delete event.$set_once;
          event.properties = Object.fromEntries(
            Object.entries(event.properties)
              .filter(([name]) => SENT.has(name))
              .map(([name, value]) => [name, bare(name, value)]),
          );
          return event;
        },
      });
    }
    // posthog-js keeps an earlier no.
    if (posthog.has_opted_out_capturing()) posthog.opt_in_capturing();
  }

  function stop() {
    if (window.posthog?.__loaded) posthog.opt_out_capturing();
  }

  card.addEventListener("click", (event) => {
    const choice = event.target.closest("button")?.value;
    if (!choice) return;
    localStorage.statistics = choice;
    if (choice === "yes") start();
    else stop();
  });
  // An answer given in another tab holds in this one too.
  addEventListener("storage", (event) => {
    if (event.key === "statistics" && event.newValue === "no") stop();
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
