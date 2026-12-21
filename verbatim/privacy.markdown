---
layout: page-with-landing-title
title: Privacy Policy
permalink: /verbatim/privacy/
body_class: verbatim
privacy_url: /verbatim/privacy/
---

Effective date: 2026-12-17

Verbatim is an Android app for memorizing Bible verses. It is free to use on one device. This policy explains what information the app handles, why, and what choices you have.

Accounts, sync, and subscriptions belong to a later version of the app. Sections marked "(online version only)" apply only once that version is available to you. Until then, the app has no accounts, no sync, and no purchases, and those sections do not apply.

## Who we are

Verbatim is published by Eudaimonia Labs LLC ("we", "us"), 202 N Cedar Ave STE #1, Owatonna, MN 55060, United States. Privacy contact: [privacy@intensions.app](mailto:privacy@intensions.app). We are the controller of the personal data described below.

## Your study data stays on your device

Your study progress, groups, journeys, settings, and any Bible text you paste in are stored on your device. You do not need an account to use the app, and without one no server of ours holds your study data and we cannot see it. Uninstalling the app deletes the copy on your device. In the online version, if you create an account and use sync, a copy of your review history is also stored on our server, as described below.

## Accounts and sync (online version only)

An account is optional. You need one only to subscribe to sync and backup.

- Sign-up: you give us an email address and a password. The app sends a verification code to that email address, and you enter it to confirm the account. Your password is stored only as a salted hash. To stop automated sign-ups, the sign-in screens use Cloudflare Turnstile, which checks that you are a person and may receive your IP address and technical browser details.
- What sync stores: when you sync, the app uploads your review history. Each entry is the Bible version, book, chapter, verse, the grade you gave, the time you reviewed it, the journey it belonged to (if any), and whether the grade came from grading a whole passage at once. It does not include the verse text. Other devices signed in to your account download the same history. Your groups, settings, and recordings are not synced.
- Account record: we also keep your account ID, email address, the date you signed up, and the status of your subscription.

Our backend runs on Supabase, which stores this data on our behalf in the United States (AWS region us-west-2, Oregon).

## Subscriptions and payments (online version only)

Sync is a paid subscription. You buy it through Google Play, which handles your payment details; we never see your card number. We use RevenueCat to manage subscriptions. RevenueCat receives your account ID and purchase information (such as which subscription you bought and when it renews) and tells our server whether your subscription is active. You can cancel at any time in the Google Play subscriptions screen.

## Deleting your account (online version only)

You can delete your account and the data stored with it:

- In the app: open the menu, go to the account section, and choose Delete account.
- Without the app: email [privacy@intensions.app](mailto:privacy@intensions.app) from the address on the account and ask us to delete it. We will delete your account and its review history from our server. If we cannot confirm that the request comes from the account owner, we may ask you to verify first.

Deleting your account removes your account record and your synced review history from our server. It does not cancel a Google Play subscription; cancel that in Google Play first. It also deletes your customer record at RevenueCat. Study data on your device is not removed by deleting the account; uninstall the app to remove it.

## Bible texts

The King James Version ships inside the app. Other Bible versions are downloaded when you choose them. The app also fetches the current list of available versions when you open the version picker or start studying. It requests the list and the downloads from our package registry on GitLab (gitlab.com), whether or not you opted in to analytics. Like any web request, this lets GitLab see your device's IP address and which file you asked for. We do not send your study data with the request. Links you tap, such as the link to this policy, open in your web browser.

## Your own Bible text

For a Bible version the app does not include, you can paste a passage you copied from Bible Gateway (biblegateway.com). The app's button for this opens Bible Gateway in your web browser, so Bible Gateway sees that visit under its own policy; the app sends it nothing. The text you paste is stored only on your device. It is never uploaded, not even if you opt in to analytics and, in the online version, not by sync. Uninstalling the app deletes it.

## Microphone and speech recognition

If you choose to recite a verse aloud, the app asks for microphone permission. You can decline and still use the app.

- Speech recognition (English only) runs entirely on your device. The recognition model ships inside the app. Your voice is not sent to us or to anyone else.
- Recording and playback (used for other languages) saves one recitation as a file in your device's temporary storage. Each new recording replaces the previous one. The file stays on your device, is never uploaded, and the operating system may delete it at any time.

## Permissions

- Internet: to download Bible versions and their list, and, only if you opt in, send analytics and crash reports. The online version also uses it for accounts and sync.
- Network state: lets the app see whether you are online and whether you are on Wi-Fi or mobile data.
- Microphone: only if you choose to recite a verse aloud, as described above.
- Google Play billing: the app declares this permission, which the online version uses to let you subscribe to sync through Google Play. The app does not read your payment details.

## Crash and error reports

If you opt in to analytics (see below), the app also sends PostHog a report when it crashes or hits an error. Without your opt-in, no report is sent. A report contains the error and its stack trace, the app version, technical device information such as the Android version and device model, and the same random ID as your analytics events. A report keeps the error type and message. SQL statements, the values passed to them, email addresses, and account IDs are removed from the message before it is sent. Reports contain no screenshots or session recordings.

## Optional analytics

The first time you open the app, it asks whether you want to share usage analytics. Nothing is sent to our analytics provider before you say yes. If you decline, the app works fully. You can change your choice at any time in the app's menu, under Privacy. Withdrawing consent is as easy as giving it.

If you opt in, we collect:

- Usage events:
  - when the app is installed, updated, opened, and sent to the background, and which screens you open;
  - when you open, start, finish a step of, or complete a journey (with the journey's ID and the step number);
  - study sessions: when one starts, finishes, or is left early, how long it took, how many verses it held, and which books, first verse, and Bible version it covered;
  - each grade you choose: which grade, whether it matched the app's suggestion, how long you took, and the verse reference (such as John 3:16) and Bible version it was for;
  - recitation scores (word and error counts only, never what you said);
  - turning the microphone on or off, and microphone permission or errors;
  - which buttons and cards you use on the dashboard, in the menu, in the verse picker, and in the guide, and the guide steps you reach, skip, or finish;
  - settings you change, and the Bible versions you download, switch to, or delete;
  - when you add your own Bible version or save pasted text into it: which version, and how many verses were saved, left out, or flagged for a check (never the text);
  - when you make a study group from the verse picker: how many books it has and which version (never its name);
  - when you finish a whole-passage recitation: how many verses got each grade;
  - when you switch analytics on;
  - when a review-schedule optimization runs: whether it was manual or automatic, the result, how many reviews it used, and how long it took;
  - how long your journey searches are (never what you typed), and the filters and sort you choose;
  - the ID of an error message the app shows you;
  - when you tap Give feedback.
- Device and app information: Android version, device make and model, device language and time zone, screen size, mobile carrier name, whether you are on Wi-Fi, mobile data, or Bluetooth, app version, whether the app was installed from outside Google Play, whether the device is an emulator, and a session ID that groups one visit's events.

Events are tied to a random ID created by the app, not to your name or an account. As with any internet connection, your device's IP address is received by PostHog, which may use it to estimate your approximate location (country and city).

We use this only to understand how the app is used and to improve it. We do not use your device's location services. We have no ads, and we do not sell your data or share it with advertisers.

## Feedback

If you opted in to analytics and tap Give feedback, the app may show a short survey from PostHog. Your answers, including anything you type, are sent to PostHog with your random ID. If analytics is off, or the survey does not open, Give feedback shows our email address and offers to open your email app; nothing goes to PostHog without your analytics consent.

## Feedback by email

If you email us, we receive your email address and whatever you write. We use it only to answer you and to improve the app.

## Legal basis (GDPR)

- Analytics, crash reports, and error reports: your consent (Article 6(1)(a)).
- Accounts, sync, and subscriptions (online version only): performing our contract with you (Article 6(1)(b)).
- Answering your emails: our legitimate interest in responding to you (Article 6(1)(f)).

## Who receives data

- PostHog, our analytics provider, processes analytics events and crash and error reports on our behalf and stores them in its United States region.
- GitLab serves the Bible text downloads.

In the online version, also:

- Supabase hosts accounts and synced review history, and processes them on our behalf.
- Resend sends the verification and account emails for us, so it receives your email address and the message.
- Cloudflare Turnstile checks sign-in screens for automated abuse.
- RevenueCat manages subscriptions on our behalf.
- Google Play processes your payment and is an independent controller of your purchase data under its own policy.

We do not share your data with anyone else, except as described under "Legal requests and business transfers".

Within Eudaimonia Labs, only the people who run the app and its servers can see this data, and only to operate, support, and improve the app. In the online version, that includes reading synced review history for support and for analysis of how well the review scheduler works across all users together; we do not use it to profile individuals.

## Legal requests and business transfers

We respond to government requests for data only when we are legally compelled to, and we can only give what we hold, which is little. We do not sell your data. If Eudaimonia Labs is part of a merger, acquisition, or sale of assets, your data could transfer to the new owner. We will tell you in the app before that happens, and before any of your data becomes subject to a different privacy policy.

## International transfers

We are in the United States, and analytics data and crash and error reports are stored in the United States. If you are in the EEA, the UK, or Switzerland, your data is transferred to the United States, or to other countries where our processors operate, when you opt in to analytics and, in the online version, when you create an account. Our data processing agreement with PostHog includes the European Commission's Standard Contractual Clauses (with the UK and Swiss versions), and PostHog participates in the EU-US Data Privacy Framework, including its UK and Swiss extensions. In the online version, the data processing agreements of Supabase and RevenueCat rely on the Standard Contractual Clauses, with the UK addendum. Resend's agreement includes the Standard Contractual Clauses and the UK addendum, and Resend also participates in the Data Privacy Framework. Cloudflare participates in the Data Privacy Framework, and its data processing addendum includes the Standard Contractual Clauses.

## Retention

Analytics events, including crash and error reports, are kept for 1 year, then deleted automatically. In the online version, account data and synced review history are kept until you delete your account. If your subscription ends, your synced history stays on our server, and you can still download it to your devices, until you delete your account. Emails are kept only as long as needed to answer you. Study data on your device stays until you delete it or uninstall the app.

Backups: PostHog keeps backups of its service for about two weeks, so analytics data deleted from PostHog can remain in them until they expire. In the online version, deleted account data can remain in our database host's backups for up to 7 days, then expires.

## Security

Analytics events, crash and error reports, downloads, and (in the online version) account and sync traffic are sent only over encrypted connections (HTTPS). In the online version, access to synced review history is restricted by database rules so that each account can read and write only its own entries. No system is perfectly secure, but we collect very little, so there is little to protect.

## Children

Verbatim is not directed to children under 13, and we do not knowingly collect their personal data. In the EEA, some countries set the age at which you can consent to data processing yourself as high as 16 (GDPR Article 8). If you are below that age in your country, ask a parent or guardian before you opt in to analytics or, in the online version, create an account. If you believe a child has sent us data, email us and we will delete it.

## Your rights

You can ask us to access, correct, or delete your personal data, to restrict or object to its use, and to give you a portable copy. You can withdraw analytics consent at any time in the app's menu, under Privacy; this does not affect what was collected before. You can delete your account as described under "Deleting your account". To make any other request, email [privacy@intensions.app](mailto:privacy@intensions.app). Because analytics data and crash and error reports are not linked to your name, we may not be able to find the data that came from your device; turning analytics off in the app stops all further analytics collection. You also have the right to complain to your local data protection authority.

### How we handle requests

- Response time: we answer within 45 days. If a request is complex we may take up to 45 more days and will tell you why. If you are in the EEA or the UK, we answer within one month, extended by up to two more months only when the law allows it, and we will tell you why.
- Identity: we may need to confirm that a request comes from you. For account data, we may ask you to write from the email address on the account. We use what you send only to check it.
- Authorized agents: someone may make a request for you if they send us your signed permission.
- Appeal: if we deny or only partly grant a request, you can appeal by replying to our answer. We will review it and respond in writing within 45 days. If you are still not satisfied, you can complain to your local data protection authority or, in the United States, to your state attorney general.
- Cost: we do not charge for requests.

## California and other US states

If you live in California or another state with a consumer privacy law, you have the right to know what personal information we collect, to request its deletion or correction, and not to be discriminated against for using these rights. We do not sell or share personal information for advertising. Email us to make a request.

## Do Not Track and Global Privacy Control

The app is not a browser and does not receive "Do Not Track" or Global Privacy Control signals. We do not sell or share personal information for advertising, so there is nothing to opt out of, and analytics is off unless you opt in. This policy page sets no cookies and runs no analytics. It is hosted on GitHub Pages and loads fonts from Google Fonts, so those services see your IP address when you open it.

## Automated decisions

We make no decisions about you by automated means that have legal or similarly significant effects. The app's review scheduler decides when a verse is next due, and its speech recognition suggests a grade. Both run on your device, only shape your own study, and you can override the grade.

## Changes

If we change this policy, we will post the new version here with a new effective date. For material changes, we will tell you in the app before they apply to you.

## Contact

Eudaimonia Labs LLC, 202 N Cedar Ave STE #1, Owatonna, MN 55060, United States. [privacy@intensions.app](mailto:privacy@intensions.app)
