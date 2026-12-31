# Changelog

All notable changes to Zrzur Mobile are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions follow the Zrzur product scheme `YY.M.N` described in the [README](./README.md#releases-and-changelog); Android test builds and release notes are on [GitHub Releases](https://github.com/zrzur/mobile/releases).

## [Unreleased]

Zrzur 26.5 on phones. Needs a server on 26.5; an older server leaves these parts out.

### Added

- Everything the desktop app has a screen for is on the phone: Discover, Designs, copying a server's setup, your data export, and the server builders (lobby, welcome questions, tickets, insights, audit log, apps, emoji, soundboard, safety filters).
- Calls: a room's status line (under its name, in the channel list, and "Set room status" in the call and the channel's menu), reactions over people's tiles, and who is watching a shared screen. A server that does not know them leaves them out.
- Stickers: send them from the emoji panel, see them in chat, and manage a server's stickers (the "Manage stickers" permission). Up to ten attachments per message, as the server allows.
- Silent messages (no notification) and scheduled messages, with a list of the ones waiting to be sent.
- Pinned chats and channels at the top of their list.
- Server tags: wear a server's tag next to your name, and see the tags others wear.
- Spam folders: message requests the server marks as spam wait in their own "Spam requests" group, and spam friend requests sit behind "Show spam requests" on the Pending tab. Neither counts in the badges.
- Connections to Spotify, Xbox, PlayStation and Bluesky (Bluesky with a code you put in your profile), and on profiles.
- Linked roles: in a role's settings, the service a member must link to take it; in Change identity on a server, Take and Drop for the server's linked roles.
- Gift links: a gift link sent alone in a message shows the gift (what it gives, from whom, the note) with Redeem; opening one goes to its own page.
- "Keep my account" when you sign in to an account you asked to delete: it shows the date and cancels the deletion, through the two-step code too.
- Discovery: "Show the server's page in search engines", off by default.

### Changed

- Embeds, bots' cards and event links look as on the desktop: a coloured stripe that is straight inside and cut only by the card's corner, on the side the app's language starts from. An event link shows its picture, when it is, how many are interested and the server, and Interested answers in place.
- Encrypted chats: the phone remembers which chats are encrypted (until you sign out). It cannot encrypt yet, so nothing is sent or forwarded there and their calls are not joined; the app says to use Zrzur on the web or on a computer.
- Calls sound better: 64 kbps, or more by the server's level, always sending (the first sound of a word is no longer cut), with redundant packets against loss. Music mode sends at 128 kbps without any voice processing, as it says.
- A dropped call tries to come back for ten minutes, with growing pauses, also when the room closed without warning.
- The output volume and a person's volume really go up to 300 %.
- The desktop app's icons: solid ones in calls, a house with a door, bars for Insights and polls, a waving hand for the lobby, a trophy for tournaments, a feather for Feathers, and the Zrzur mark for bots. Every call button has one shape and size.
- Colours as on the desktop: boxes take its card colour, light pages are white. Icons no longer sit on discs or tiles, and Designs and Discover lost their glow.
- A failed action (pin, unpin, react, remove reactions, add a friend, unblock) says why in the same short note everywhere.
- Profile notes are kept with your account, the same on every device; a note from this phone moves to the account once. A server without notes keeps it on the phone.
- An end-to-end encrypted chat says "Encrypted message" (in the chat and in the list) instead of showing nothing. Phones can't read or write them yet.
- Server channels no longer show "started a call" lines.

### Fixed

- Push to talk: the microphone could open by itself after undeafening, when the talk button had been let go while deafened, and the mute buttons outside the call bar opened it. Now only holding the talk button does. If the voice settings can't be read, a call starts muted.
- Message requests did not show up, and some counts and switches (server tags, saved messages, profile activity, events) did not update until the screen was opened again.
- The conversation list kept an empty second line after signing out and in again, or when the newest message was a call line.
- Gift and other errors say what happened (a used gift link, all Wings given, an action that can't be done right now) instead of a general error.

### Changed

- The repository's front page is shorter and its README says what is where: how to contribute and the security policy are in `.github/`, the publication policy and the licence of the Expo template in `docs/`.

### Removed

- The input volume and input sensitivity settings: they never changed anything on a phone.

## [26.4.0] - 2026-12-09
### Added

- Applications (when the server turns them on): members apply to a server's forms (staff, a team, verification) from the server menu or a panel's Apply button, and follow their own applications. Reviewers see the waiting applications oldest first, filter by form and status, vote and leave private notes (Level 3), and accept or refuse with a reason; accepting gives the form's roles. People with Manage server make and edit forms (short and long answers, one or several choices, a check box) with a preview of what applicants see, set who may apply, the wait after a refusal and how many may wait, and post the panel in a channel with their own button words. Server settings has an Applications section (on/off, reviewer roles, log channel).
- Server limits come from the server's level: where a Level 3 server allows more, the screen says so, and what is past the limit stays saved and paused.
### Added

- Teams (proposal 0008): a team's tag shows before a person's name in chats, member lists and the profile, and reads left to right inside Arabic. A team's page has its logo, name, tag, region, members with their roles, record and trophies, with Join or Decline for an invite, Apply (with the team's questions), Withdraw, Team chat, Leave and Report team. My teams lists invites, your teams and the applications you sent; Create a team takes the name, tag, description, games, region and languages. Profiles list a person's teams and Discover has a Teams tab ("Recruiting now", by game, region and language).
- Teams: leaders manage their team on the phone too. Manage team changes roles (co-captain, member), hands over the captaincy and removes members (both ask twice), invites people with an optional message, lists and cancels sent invites, and accepts or refuses applications with an optional reason. Edit team changes the name, tag, description, games, region, languages, logo, recruiting (open, note, questions) and, with Feather, the banner, the tag colour and up to three questions. The captain disbands a team by typing its name. "Show tag" moved to the profile settings, as on the web. Teams are hidden when the server turns them off (`features.teams`), and trophies show the tournament and server names.
- Teams: a logo larger than the team's limit (`team_logo_size`, 1 MB without Feather) is refused before it uploads, with the limit named and the Feather hint; the server's `TeamLogoTooLarge` says the same.
### Added

- Tournaments, in servers that turn them on (Server settings → Tournaments). See a server's tournaments by upcoming, live and finished. Register alone or as a team's captain, invite players, check in with a countdown, and see your next match. Follow the live bracket (single and double elimination, round robin, groups then knockout) and the league tables. Match pages have "We're here", score reports with a screenshot, disputes and referee decisions. Organisers and referees can approve entries, disqualify with a reason, set the seeding and read the log, and the editor has every option. Limits come from the server's level, and options above it carry a "Level 3" lock.
- Features communities asked for: registration questions and "I accept the rules", a map veto on the match page, agreed times for league and group matches, Add to my calendar, the most valuable player vote after the final, team substitutes, and Run again for organisers.
- Live commentary: in a commentary room one or two commentators talk and everyone else listens. Joining to listen never asks for the microphone, and a full room says "Room full".
- Server cost limits (proposal 0007): a commentator's shared screen is capped at the quality the voice join answers (`screen_quality`: 720p at 30 fps, or 1080p at 60 fps on Level 3). The commentary card shows the time on air and, on a server with a daily limit (3 hours per server per day, UTC), the time left today from the server's `closes_at`, a notice with the Level 3 hint ten minutes before the close (also from `TournamentCommentaryClosing`) and, after it, that today's broadcast time is used up, with Open again for organisers, referees and commentators (its `daily_limit` and `instance_busy` refusals have their sentences). When every live room of Zrzur is in use, a listener is told so, with no Level 3 hint. A listener the room sends no video (`video: false`, too many watching) subscribes to sound only and is told so; a commentator's screen encoding is capped at the join's `screen_max_bitrate`. Listener limits come only from the perks (free 25, Level 3 500 per room); without the route's `top` the full room shows no Level 3 number. A full room names its limit (25 free) and the Level 3 one from the perks. An archived tournament keeps its summary, champion, trophies and final tables (a league's, or one per group), with a line about the history days and the Level 3 hint; the bracket, matches and log are hidden without errors.
- Tournaments follow the backend more closely: every list is read page by page (a server's tournaments, entries, the log, Discover with its `next` cursor and a profile's tournaments), roles come from the server's answer (Manage server counts as organiser), Finish is gone while a tournament runs (it ends on its own), joining a team accepts the rules, a waitlisted entry can check in, an incomplete team is told apart from one waiting for approval, the MVP vote shows whom you voted for, and the match page shows who is here with the no-show countdown. The log is written in words, the editor keeps the structure of a running tournament fixed, a deleted tournament closes its page with a note, the app fetches what it shows again when it reconnects or comes back, and signing out forgets the tournaments and the servers' levels. Big brackets draw only the rounds on screen, and counts and names read right in every language.
- Tournament invitations: a captain invites substitutes (they count toward the two and show as invited until they accept with the rules, or decline, also while the tournament runs) and can withdraw any pending invitation; an invited player can decline. A referee can change a decided match while the matches it led to are undecided. A closed commentary room says why (the day's time, Zrzur busy, switched off by an organiser, or the tournament is over), and a finished tournament's room stays live for its last hour. New refusals (`own_match`, `too_many_invites`, `channel_budget`) are said in words.
- Discover › Tournaments: public tournaments by game, region and status, with today's numbers. Profiles show tournament trophies and the latest tournaments played. Tournament announcements in chat, and their notifications, open the tournament or the match.

## [26.4.0] - 2026-12-06

### Added

- Ignore someone without blocking them, from their profile's menu: no notifications, pings or rings from them, their direct message stays quiet like a muted one, and their messages fold into "ignored messages" you can show or hide. They are not told and can still message you. The list is in Settings → Privacy.
- Every voice room has its chat beside the call: the room's own messages, or the text channel the server links to the room. Server settings → a voice room's Overview has the "Chat in Zrzur Voice" choice. When you can't see the linked channel, the room's own messages are shown and the app says so.
- An event link sent alone in a message shows the event (day, title, when, where and View event) instead of the website preview. Short event links (zrzur.cc/e/…) and links to a server's event open the event in the app.
- The "Create polls" permission (server roles, channel overrides, groups and bots). Without it the poll button is gone.

### Changed

- A private profile shows others only the plain picture, the name and the username: no banner, decoration, pronouns or other details.
- A private channel or voice room shows a lock in the channel list.
- Channels outside a category sit at the top of the list without a "Text channels" heading, in the channel list and in Server settings → Channels.
- Polls: the answers with the most votes are marked when the poll ends, and a poll in a channel where you can't vote says so.

### Security

- Signing out or being signed out elsewhere now also clears this phone's saved notification settings and recent places, stops notifications for that account, and a slow account check can no longer sign you back in or undo a sign-out.
- The "Sign in with Zrzur" screen shows the same permissions that will be granted when the link leaves them empty.
- The Android release key is only used for builds of the main branch and release tags, and a release is only built from a commit on main that passed its checks.

### Fixed

- Room size in Server settings → Channels: "No limit" removes the limit again, and rooms go up to 99 people, as on the web.
- The "Contact" entry in Settings shows one word in your language instead of a list of all languages.
- The owner of a temporary voice room gets the room's owner controls again.
- A poll can't be sent with an answer of emoji only or two answers that are the same, as on the web, and the app says why.
- Error messages say what went wrong in the same words as the web (for example a full group, too many speakers or events, or a missing permission) instead of a general error.
- Bug reports, security reports and feedback sent from the app are now accepted by the server, and your own security reports show the "Private" label.
- Opening a direct message from the friend tiles or the home page's online friends, and changing your status, no longer fail silently when the request fails: the phone buzzes to say it did not work.
- Texts that were out of date in some languages (for example the room-size "people" count) now show the current translation.
- Spanish: the Discover tab is translated.

## [26.3.12] - 2026-12-04

### Added

- An "in a call" notification on Android shows the call and its time; tap it to go back to the call, or press Disconnect to leave. ([#36](https://github.com/zrzur/mobile/pull/36))

### Fixed

- Voice calls keep going when you switch to another app or turn the screen off, and the app stays connected. ([#36](https://github.com/zrzur/mobile/pull/36))

## [26.3.11] - 2026-12-03

### Fixed

- Swipe to reply: the reply arrow shows on tall messages too, and a slightly crooked swipe still counts. ([#34](https://github.com/zrzur/mobile/pull/34))
- Server icons can be dragged to reorder them again. ([#34](https://github.com/zrzur/mobile/pull/34))
- Sheets and dialogs come back down after you close the keyboard with Back. ([#34](https://github.com/zrzur/mobile/pull/34))
- Nameplates stay visible when you press a member in the list. ([#34](https://github.com/zrzur/mobile/pull/34))

## [26.3.10] - 2026-12-03

### Changed

- On tablets the message box sits at the bottom of the chat, and page headers line up with the side menu. ([#33](https://github.com/zrzur/mobile/pull/33))
- Smoother motion everywhere: chat, swipe to reply, server and channel lists, sheets and dialogs, calls, pictures and video, the calendar, settings and sign-in. Steps mirror in Arabic. ([#21](https://github.com/zrzur/mobile/pull/21) to [#29](https://github.com/zrzur/mobile/pull/29))
- One set of controls for every screen. Removing a friend or blocking someone asks first, Block is in the DM menu, poll answers are ordered by dragging, and every chooser opens as a sheet. ([#31](https://github.com/zrzur/mobile/pull/31))

### Fixed

- GIFs load again: the picker, categories and search use the same address as the web app. ([#32](https://github.com/zrzur/mobile/pull/32))
- Nameplates in the member list look as on the web, and custom status emoji show as pictures everywhere. ([#32](https://github.com/zrzur/mobile/pull/32))
- Android Back closes the "+" panel instead of leaving the chat. ([#32](https://github.com/zrzur/mobile/pull/32))

## [26.3.9] - 2026-12-02

### Changed

- Recovery codes can only be generated, not viewed again. ([#20](https://github.com/zrzur/mobile/pull/20))
- Channels open faster, and older messages load without jumps. ([#20](https://github.com/zrzur/mobile/pull/20))

### Fixed

- The server banner no longer shows twice, and tapping a channel several times opens one screen. ([#20](https://github.com/zrzur/mobile/pull/20))
- On Android the message box comes down when the keyboard closes. ([#20](https://github.com/zrzur/mobile/pull/20))

## [26.3.8] - 2026-12-02

### Fixed

- On a stage, a listener can no longer press share screen or camera, and a track the voice server refuses says "Missing permission" instead of a failed connection. ([#19](https://github.com/zrzur/mobile/pull/19))

## [26.3.7] - 2026-12-02

### Added

- Slash commands with "Frequently used" commands, a strip of bots to filter by, and options typed in the message box with their choices and autocomplete. ([#18](https://github.com/zrzur/mobile/pull/18))
- Maths in messages, drawn with KaTeX. ([#18](https://github.com/zrzur/mobile/pull/18))

### Fixed

- The app reconnects as soon as the network returns, and typing while offline no longer crashes. ([#18](https://github.com/zrzur/mobile/pull/18))
- A bot's private reply shows its text, and deleted accounts show as "Unknown user". ([#18](https://github.com/zrzur/mobile/pull/18))

### Security

- node-forge 1.4.4. ([#17](https://github.com/zrzur/mobile/pull/17))

## [26.3.6] - 2026-12-01

### Changed

- Faster start: the server settings and the latest messages are kept on the device, so the app and channels open without waiting. ([#16](https://github.com/zrzur/mobile/pull/16))
- Bot cards, buttons, menus, forms and slash commands work as on the web. ([#16](https://github.com/zrzur/mobile/pull/16))
- iPad sheets and long lists stay above the keyboard, and older messages load before you reach the top. ([#16](https://github.com/zrzur/mobile/pull/16))

## [26.3.5] - 2026-12-01

### Changed

- Nothing sits under Android's navigation buttons, sign-in and sign-up are simpler, and the message box looks like the website again. ([#15](https://github.com/zrzur/mobile/pull/15))
- Sheets rise with the keyboard on Android. ([#15](https://github.com/zrzur/mobile/pull/15))

### Fixed

- Turning on the camera or sharing the screen no longer drops you from the voice room. ([#15](https://github.com/zrzur/mobile/pull/15))

### Security

- Patched glob and minimatch. ([#14](https://github.com/zrzur/mobile/pull/14))

## [26.3.4] - 2026-12-01

The first Android test build on GitHub Releases. ([#10](https://github.com/zrzur/mobile/pull/10), [#12](https://github.com/zrzur/mobile/pull/12), [#13](https://github.com/zrzur/mobile/pull/13))

### Added

- Privacy settings: a private account, message requests, and who may send friend requests, see the profile and see what you have in common. ([#10](https://github.com/zrzur/mobile/pull/10))
- Temporary voice rooms: moderate, mute, remove and hand over a room. ([#10](https://github.com/zrzur/mobile/pull/10))
- Zrzur Plus and Feathers shown as status only; nothing can be bought on the phone. ([#10](https://github.com/zrzur/mobile/pull/10))

### Changed

- The phone and iPad app is redesigned to match the web app, screen by screen. ([#9](https://github.com/zrzur/mobile/pull/9))

### Security

- cross-spawn 7.1.2. ([#11](https://github.com/zrzur/mobile/pull/11))

## [26.3.3] - 2026-11-29

### Changed

- Product version 26.3.3. ([#7](https://github.com/zrzur/mobile/pull/7), [#8](https://github.com/zrzur/mobile/pull/8))

## [26.3.0] - 2026-11-25

First release of the Zrzur phone app for Android, iPhone and iPad, built with Expo and React Native.

### Added

- Android builds in GitHub Actions: arm64 only, with a Gradle cache. ([#4](https://github.com/zrzur/mobile/pull/4))

### Changed

- LICENSE holds the official GNU AGPL-3.0 text; NOTICE names the parts that come from Stoat Frontend and credits Hugeicons. ([#1](https://github.com/zrzur/mobile/pull/1), [#3](https://github.com/zrzur/mobile/pull/3))

[Unreleased]: https://github.com/zrzur/mobile/compare/v26.4.0...HEAD
[26.4.0]: https://github.com/zrzur/mobile/releases/tag/v26.4.0
[26.3.12]: https://github.com/zrzur/mobile/releases/tag/v26.3.12
[26.3.11]: https://github.com/zrzur/mobile/releases/tag/v26.3.11
[26.3.10]: https://github.com/zrzur/mobile/releases/tag/v26.3.10
[26.3.9]: https://github.com/zrzur/mobile/releases/tag/v26.3.9
[26.3.8]: https://github.com/zrzur/mobile/releases/tag/v26.3.8
[26.3.7]: https://github.com/zrzur/mobile/releases/tag/v26.3.7
[26.3.6]: https://github.com/zrzur/mobile/releases/tag/v26.3.6
[26.3.5]: https://github.com/zrzur/mobile/releases/tag/v26.3.5
[26.3.4]: https://github.com/zrzur/mobile/releases/tag/v26.3.4
[26.3.3]: https://github.com/zrzur/mobile/releases/tag/v26.3.3
[26.3.0]: https://github.com/zrzur/mobile/releases/tag/v26.3.0
