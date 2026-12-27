// Sends an answer to the site's PostHog survey through PostHog's public capture address: no cookie, nothing
// stored, and nothing sent before "Send". Each answer goes under a random ID of its own.
const dialog = document.getElementById("survey");
const { key, host, survey, question } = dialog.dataset;
const form = dialog.querySelector(".answer");
const send = form.querySelector("button");
const status = form.querySelector('[role="status"]');
let email;
let submission = crypto.randomUUID();

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const answer = form.elements.answer.value.trim();
  if (!answer) return;
  send.disabled = true;
  send.textContent = "Sending";
  status.textContent = "";
  try {
    const response = await fetch(`${host}/i/v0/e/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify({
        api_key: key,
        event: "survey sent",
        distinct_id: submission,
        properties: {
          $survey_id: survey,
          $survey_questions: [{ id: question, question: document.getElementById("survey-title").textContent, response: answer }],
          [`$survey_response_${question}`]: answer,
          $survey_submission_id: submission,
          $survey_completed: true,
          $process_person_profile: false,
          $geoip_disable: true,
          $current_url: location.origin + location.pathname,
          feedback_screen: location.pathname,
        },
      }),
    });
    if (!response.ok) throw new Error(`PostHog answered ${response.status}`);
    form.reset();
    submission = crypto.randomUUID();
    status.textContent = "Sent.";
  } catch (error) {
    console.error("The answer was not sent.", error);
    const link = Object.assign(document.createElement("a"), { href: email, textContent: email.replace("mailto:", "") });
    status.replaceChildren("It did not send. Write to ", link, ".");
  } finally {
    send.disabled = false;
    send.textContent = "Send";
  }
});

export default (mailto) => {
  email = mailto;
  status.textContent = "";
  dialog.showModal();
};
