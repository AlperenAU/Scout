<p align="center"><img src="mark.svg" width="68" alt=""></p>

<h1 align="center">Scout</h1>

<p align="center"><strong>A local job search and application tracker for Windows and Chrome.</strong></p>
<p align="center">
  <a href="https://github.com/AlperenAU/Scout/releases/latest">Download for Windows</a> ·
  <a href="Quick%20start.md">Setup guide</a> ·
  <a href="CHANGELOG.md">Version history</a> ·
  <a href="https://github.com/AlperenAU/Scout/issues">Issues</a>
</p>

Scout collects openings from job boards and email alerts, helps you fill out the applications you choose, and tracks what happens after you submit. Your dashboard runs on your PC. You can start without connecting a mailbox or paying for an API.

![Scout job inbox with example robotics internships and source filters](docs/inbox.png)

## From a job alert to an interview

1. **Find openings.** Choose roles, locations and experience levels. Scout ranks matches, explains why they appeared and keeps saved or dismissed listings from resurfacing as new jobs.
2. **Prepare a selected application.** Import a CV or enter your details. The Chrome extension previews fields on supported employer forms. Edit or skip individual answers, verify the employer and review the selected CV before attaching it. You submit the application yourself.
3. **Track the result.** Record an application manually or let Scout match recent Gmail and Outlook receipts. Ambiguous messages go to a review queue. Keep dates, notes and the CV version with each application, even if the original listing expires.

<details>
<summary><strong>See application history and email matching</strong></summary>

![Applied jobs with an interview, CV version and one email awaiting review](docs/applied.png)

</details>

<details>
<summary><strong>See reusable answers</strong></summary>

Save a response for one employer or reuse it across companies. Matching answers start unchecked in the extension. Local templates and optional on-device Chrome AI can help draft motivation answers.

![Reusable answers with employer scope and confirmation dates](docs/answers.png)

</details>

*Screenshots use fictional applications and sample messages.*

## Try it on Windows

1. Install [Python 3.10 or newer](https://www.python.org/downloads/windows/) with `py` or `python` on PATH, and Google Chrome 116 or newer.
2. Get the **Windows ZIP** from [Releases](https://github.com/AlperenAU/Scout/releases/latest). Extract the entire folder to a private, writable location. The launcher needs Python and the neighboring files.
3. Open **Scout.exe** for the tray app or **Start Scout.cmd** for a console. The [dashboard](http://127.0.0.1:52743/) opens locally. If you downloaded source code, use the command file or build the launcher below.
4. Choose **Preferences** and save a search. For a first test, select **Profile**, save sample details, and load the included **Chrome extension** folder via Developer mode at `chrome://extensions`. Choose **Try a practice form** and click Scout in the Chrome toolbar.

See the [setup guide](Quick%20start.md) for mail connections, scheduled checks, CV imports, updates and troubleshooting.

## Sources and limits

| Source | How Scout uses it |
| --- | --- |
| Greenhouse, Lever, Ashby | Public postings for the employer board IDs you choose |
| SimplifyJobs | Internship and new graduate listings |
| Himalayas, Remotive | Remote job feeds |
| Handshake, LinkedIn | Search shortcuts, imported links and optional email alerts via Outlook and Gmail |

LinkedIn Easy Apply uses manual copy tools. Other sites can require manual entry for embedded forms, custom controls and sensitive questions. Scout does not click Submit. Some employers may save fields or upload a CV immediately when you fill them.

## Where your data goes

- Scout binds to `127.0.0.1:52743` for a single user. Use a trusted PC. Other software on that PC can access the running local service.
- Windows account protection covers the saved profile, CV, answer library, Gmail app password and pending email summaries. Job links, notes, application history and settings are stored locally in an unencrypted SQLite database.
- Mail connections and confirmation matching are optional. The readers check recent candidates, leave mail unchanged and do not store full messages. Matching uses English wording, sender domains and posting details. It can miss or misclassify messages.
- Public feeds receive search requests. Himalayas receives role keywords. Scout uses no hosted AI service. Never share your `data/` folder or include real applications or credentials in issues.

## Build and test

From the project root in PowerShell, run the following commands. Use `python` instead of `py -3` if needed.

```powershell
py -3 -B -m unittest discover -s tests -v
.\launcher\Build.ps1
py -3 -B tools\package.py
```

The tests use synthetic fixtures and temporary databases. The launcher build uses the Windows .NET Framework C# compiler. The packaging script writes a versioned ZIP in `dist/` using an explicit list of runtime files.

| Component | Files |
| --- | --- |
| Local web server, storage and scheduling | [scout.py](scout.py) |
| Listings, email, CV and tracking | [feeds.py](feeds.py), [alert_mail.py](alert_mail.py), [confirmations.py](confirmations.py), [cv_reader.py](cv_reader.py), [tracker.py](tracker.py) |
| Dashboard | [index.html](index.html), [app.js](app.js), [profile.js](profile.js), [tracker.js](tracker.js), [style.css](style.css) |
| Browser integration | [Chrome extension](Chrome%20extension/) |
| Windows app | [Launcher source and build script](launcher/) |

For a bug report, include the Scout version, Windows and Chrome versions, steps using fictional data, and the expected and observed results. See [third-party notices](THIRD_PARTY.md) for the bundled PDF parser and external integrations.
