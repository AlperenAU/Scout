# Scout · Local job search

## First launch

Scout runs on Windows with [Python 3.10 or newer](https://www.python.org/downloads/windows/) and Chrome 116 or newer. Make sure `py -3 --version` or `python --version` works in PowerShell. No paid API key is required.

1. Download the Windows ZIP from [Releases](https://github.com/AlperenAU/Scout/releases/latest). Extract the full folder to a private location where you can write files. Keep the launcher, application code and Chrome extension together.
2. Double-click **Scout.exe**. This unsigned launcher starts Python in the background. You can also use **Start Scout.cmd** for a console with diagnostics or to run the source directly. Close the console to stop that session.
3. Open **Preferences** to choose the listings to search for. You can use the dashboard before connecting any mailbox.
4. For quicker access, make a shortcut to **Scout.exe** or pin it to Start. Closing the dashboard leaves the tray app running. Right-click the Scout icon near the clock and select **Exit Scout** to stop it.

## Updating

Exit the tray app or close the old console and dashboard tabs. Back up the private `data` folder, then extract the new files into the existing application folder. Keep the same Windows account and path. If you installed the extension, open `chrome://extensions`, click the reload icon on Scout and verify **1.3.0**. Reopen Scout. Your existing history, profile, CV and connections stay in your local data folder.

## Set up application autofill

If you previously saw “Extension context invalidated”, use **Profile → Try a practice form** in the new dashboard or [open the practice form directly](http://127.0.0.1:52743/practice) while Scout is running. Click Scout in the Chrome toolbar to reconnect to the practice form. For a real job, use **Prepare application** again after reloading the extension.

1. Open **Profile**. Choose or drop a CV, or enter your details manually. The reader accepts an unlocked text PDF, DOCX or UTF-8 TXT up to 6 MB. It reads up to 16 PDF pages and 90,000 characters. Scanned images need a text version.
2. Check the suggestions against **Extracted text**. Correct name splits, dates, and any reversed employer and title pairs. Add missing jobs or degrees, most recent first. A new import fills empty fields and keeps sections you already populated. Clear entries first if you want to replace them. The original document is kept unchanged. Download it if you need a separate file to attach.
3. Review the details, tick the approval box at the bottom and select **Save profile**. You can return here to edit, remove a CV, or delete the profile. Save changes after removing an attachment.
4. In the **Chrome extension** card, copy the folder path. Open `chrome://extensions` in a new tab, turn on **Developer mode**, choose **Load unpacked** and select the **Chrome extension** folder inside Scout. Pin **Scout · Application assistant** using the extensions menu. Refresh your Scout dashboard. The card should now say **Extension connected**. Keep that folder in place. If Chrome is managed and blocks unpacked extensions, ask the administrator.
5. Choose **Try a practice form**, open it and click Scout in Chrome's toolbar. The practice page has a sample Cobot question and CV upload. It stays on this PC and has no submit button. The prefilled portfolio, cover letter and salary fields should stay unchanged.

### Fill a selected job

From **Inbox** or **Saved**, choose **Prepare application → Open selected job**. Keep the original dashboard tab open. Navigate to the employer's application form using the new tab. Click the Scout extension when the fields are visible. Check the employer, job and website before approving. Edit suggested text or uncheck any field you prefer to handle yourself. Confirm the destination and click **Fill selected fields**. Some employers save entries immediately.

Scout can fill recognized English text fields and standard dropdowns. On multi-page forms, open the extension once per page. On applications with several employers or degrees, add the empty rows yourself and verify the order in the preview. Check each site's validation messages. Finish sensitive questions, consents, signatures, verification and submission yourself.

**CV attachment.** Scout selects your saved CV by default when it finds a single clearly labeled, empty résumé field that accepts the file format. Check the filename and site. Uncheck **Attach saved CV** to skip it. Clicking **Fill & attach CV** may upload the file to the employer immediately. Verify the filename and upload status on the application page. For custom uploaders or unsupported fields, use **Profile & CV → Download CV** and attach it manually.

**Motivation questions.** Recognized questions such as “What interests you about this internship, and why Cobot?” get an editable draft. Check the wording, word count and facts. Select the checkbox beside the question to include it. Edits clear that approval. Use **Refine draft** to add a short phrase describing a specific responsibility or company detail, click **Draft locally**, then **Use in preview**. You can also type your own motivation question in **Draft answer** and copy the result. Choose **Save to Answers** or copy your draft before closing the popup.

Local drafts use writing templates, the selected job and saved professional details. They may miss context or propose interests you do not share. The Cobot example uses [Cobot's description of Proxie](https://www.co.bot/vision). For other employers, include a concrete detail to make the answer more specific. The optional **Draft with Chrome AI** button appears only when Chrome reports an on-device model already available. It uses professional details and job context, with no paid API or model download requested by Scout.

### Reuse answers

In **Answers → New answer**, enter the original question, a response and an optional employer. For motivation questions you can also expand **Draft a motivation answer**, select a listing and draft locally. Check the facts and tick the review box before saving. In the extension you can use **Draft answer → Save to Answers**. This uses the selected employer when known. If the employer is missing, the answer is available for all employers.

The extension suggests saved responses on matching empty text fields. These suggestions start unchecked. Compare the employer and question, then approve each answer you want to use. Similar questions or a different employer may need changes. Use **Profile & CV** to copy text for unsupported forms. You can edit, reconfirm or delete each entry under **Answers**. Windows protects the answer library under your account.

**LinkedIn Easy Apply.** Open a LinkedIn listing through **Prepare application** and click the extension. On LinkedIn, Scout shows copy tools and draft generation without reading or writing LinkedIn form fields. Use **Profile & CV** to copy individual details or download your CV. In LinkedIn, use [Job application settings](https://www.linkedin.com/help/linkedin/answer/a512405) to upload and reuse a résumé. Choose it yourself in Easy Apply. Paste your motivation question into **Draft answer**, review the result and copy it into LinkedIn. LinkedIn [restricts third-party automation](https://www.linkedin.com/help/linkedin/answer/a1341543). If the job takes you to a supported external application, reopen Scout on the employer's site for autofill.

Embedded forms, custom widgets and unsupported labels may require manual entry. If a new tab loses its connection, navigate to the application in the original tab Scout opened. Re-prepare after a profile edit, after restarting Chrome, or after 45 minutes. The extension keeps the selected job and tab association in session memory and requests the saved profile from the open Scout dashboard for preview. It reconnects automatically on Scout's local dashboard and practice page. On an application it uses the Chrome toolbar action to access the active tab.

The profile and original CV are protected with Windows DPAPI under your Windows account. Downloaded copies are regular files. The dashboard can display the details to anyone using your unlocked session. Use a private Windows account and close Scout when you are done. The PDF parser is bundled in pdf-reader.zip with its license. No cloud AI is used for CV extraction or autofill.

## First search

1. In **Preferences**, enter up to eight fields or titles separated by commas. For example, try `finance, accounting, audit`. Each is an alternative. Use a few related titles if your field has several names.
2. Enter optional locations separated by semicolons, such as `Chicago, IL; Boston; Remote`. Remote includes geographically restricted jobs. Confirm eligibility on the original posting. Location matching uses text and some common aliases. It does not calculate commuting distance.
3. Select any combination of experience levels. Without a selection, all levels are eligible. Some listings lack seniority information. Use the checkbox below the levels if you only want listings with known values.
4. Choose at least one automatic source for hands-free searching. Click **Save & search**. Adjust these settings whenever you like.
5. Use **Match details** to inspect a listing, **View job** to read the original, or **Save** to keep it locally. **Dismiss** hides it until you restore it. Saving does not notify an employer. Scout never submits applications.

## Track applications

Opening a selected job through **Prepare application** moves it to **Saved → Preparing**. A successful fill moves it to **Ready for review**. Practice is separate. You can change these stages on a saved job. When the extension attaches a CV, Scout records the selected filename and version identifier. Check which CV was actually submitted and correct it in the application record if needed.

After you submit a job application, choose **Mark applied** on the listing in Inbox, Saved or Dismissed. Check the date and add optional notes, such as a confirmation number. Filling a form never marks it as submitted.

Use **Applied → Add past application** for earlier applications. Enter a title, company and date. Include the posting link when available so Scout can recognize the same listing in future searches. Listings with a different link but the same title and employer get a warning.

The **Applied** tab keeps a searchable copy even if the posting expires. Choose **Edit application** to update the stage to **Interview** or **Closed**, or change the date, CV version or notes. **Undo applied** deletes the record and notes, returning the job to its previous list if it is still available there. Standalone entries have **Remove**. Neither action withdraws an application. Scout stores these records and notes in the local jobs database, so leave sensitive details out of notes.

## Application confirmations

1. Open **Email alerts**. Connect each account if needed using the instructions below. Under **Application confirmations**, choose **Enable & check** separately for university Outlook and Gmail. This expands the search beyond the two job boards to include employer and recruiting emails.
2. Keep **Preferences → Check automatically each day** on. Scout checks for confirmations about once an hour while running, including in the tray. The optional Windows task also checks at its daily run. Use **Check confirmations** to run it immediately, or **Pause** to stop confirmation checks for one mailbox while keeping job alerts.
3. Check **Applied** for records labeled Gmail or Outlook. Scout looks for English submission acknowledgments and uses a matching sender domain plus a unique posting link or matching title and employer. The default date comes from the email and can be edited. Existing records keep their dates, notes and stages.
4. For uncertain matches, choose **Match job** to link the email to a listing or add a past application. Use **Ignore** to clear an unrelated suggestion. If Scout made a mistake, **Undo applied** removes the record. The same email will be skipped on the next check.

The [Gmail reader](https://developers.google.com/workspace/gmail/imap/imap-extensions) and [Outlook reader](https://learn.microsoft.com/en-us/graph/search-query-parameter) check the Inbox for recent messages with relevant subject words. They look back seven days, consider up to 100 recent candidates and read up to 60 new candidate bodies per check. Archived messages, unusual wording and missing confirmations can be missed. Mark these applications manually. Scout leaves mail unchanged and never opens email links. It compares messages locally, saves no full bodies, protects pending subjects and sender domains with Windows, and keeps processed ID hashes for 30 days. Pending reviews stay until handled or disconnected. Disconnecting keeps recorded applications.

## Automatic email imports

Choose **Email alerts** in the top bar. Keep Handshake and LinkedIn enabled under Preferences and turn on email notifications for both saved searches. Scout keeps the mailboxes separate and does not set up forwarding.

1. **Handshake via university Outlook** — Enter your university Microsoft sign-in address. Review the Microsoft terms and click **Sign in with Microsoft**. The first connection downloads Microsoft Graph Authentication 2.42.0 from PowerShell Gallery and verifies the package before use. Complete the Microsoft sign-in prompt. No Outlook desktop app is needed. The Mail.Read permission covers the mailbox. Scout searches Handshake sender metadata and requests message bodies for recent job-related alerts. If your university blocks consent, ask IT whether delegated Mail.Read is available for Microsoft Graph PowerShell. Gmail can run independently.
2. **LinkedIn via Gmail** — With [2-Step Verification](https://support.google.com/accounts/answer/185833) enabled, create a dedicated [Google app password](https://myaccount.google.com/apppasswords) named Scout if your account supports it. Enter the Gmail address and that code only in the local Scout form. Never use the main account password. An app password can grant broader access than the reader uses. Scout uses encrypted IMAP, selects the Inbox in read-only mode and reads matching mail without marking it read. Leave alerts in the Inbox until checked. Windows protects the local app password in data/gmail.dpapi for your Windows account.
3. Each account checks immediately on connection. **Check now** manually checks one mailbox. **Refresh** in the job inbox checks public feeds. Under **Preferences**, keep **Check automatically each day** selected. To run while Scout is closed, expand **Background refresh** and click **Enable Windows task**. You must be signed in to Windows.

Each check looks back seven days, handles up to 60 recent candidates per mailbox and skips messages already processed. Microsoft checks up to 100 recent Handshake headers. The importer recognizes direct job links and some wrapped destinations, including Outlook Safe Links. Opaque tracking redirects may be missed. A listing without a readable title uses its job ID. Email alerts are kept even outside your local filters because the boards already applied their own saved searches. Existing saved or dismissed jobs keep their status.

Scout saves account addresses, sync counts, job data and temporary message ID hashes. It does not save raw emails. **Disconnect** stops that mailbox's checks and keeps imported jobs. For Gmail it removes the protected key. Revoke the app password on Google too. Microsoft Graph PowerShell caches a [shared Windows user session](https://learn.microsoft.com/en-us/powershell/microsoftgraph/authentication-commands#use-disconnect-mggraph). Disconnecting Scout leaves this session alone. To also sign out of Graph PowerShell, run the following from the Scout folder in PowerShell. This affects other Graph PowerShell uses under this Windows account.

```powershell
Import-Module .\data\Microsoft.Graph.Authentication-2.42.0\Microsoft.Graph.Authentication.psd1
Disconnect-MgGraph
```

## Search shortcuts and manual fallback

- [Handshake](https://support.joinhandshake.com/hc/en-us/articles/218693388-Saving-Job-Searches-and-Receiving-Job-Alerts) and [LinkedIn](https://www.linkedin.com/help/linkedin/answer/a511279) offer job alerts. Set up the searches in Chrome using your existing accounts. In Scout, expand **Use your saved search links** and paste the search results URLs. Use search URLs only, never sign-in links, codes or passwords.
- The Handshake shortcut defaults to the jobs page. The LinkedIn shortcut uses your first title and location plus approximate experience filters. A custom URL overrides these defaults. These shortcuts open the boards in Chrome. They do not grant Scout access to the boards or your university email.
- Use **Inbox → Add jobs** to paste copied alert content or direct job links, or to open a downloaded alert email in .eml format. Review the titles and add any missing company or location details. Uncheck unwanted jobs before adding. Email parsing happens locally. The original email is not stored in the database.
- The importer recognizes direct job links, including some Outlook Safe Links. If an email uses an unsupported redirect, open the posting and add its final HTTPS URL and title manually. Manually added jobs stay visible even if they do not meet the search filters.

## Automatic sources and limits

- [Simplify internships](https://github.com/SimplifyJobs/Summer2027-Internships) and [new-grad roles](https://github.com/SimplifyJobs/New-Grad-Positions) focus on early-career technical roles. Listings may close before a feed updates.
- [Himalayas](https://himalayas.app) receives your role keywords and returns the first page of remote results for each. Scout filters those results locally. Deselect it if you want to avoid sending search terms to that service.
- [Ashby](https://developers.ashbyhq.com/docs/public-job-posting-api) checks employer boards. For jobs.ashbyhq.com/notion enter `notion`. Use up to ten IDs separated by commas. The company label may be derived from the board ID.
- [Remotive](https://github.com/remotive-com/remote-jobs-api) provides remote openings. Scout checks this feed at most once every eight hours and links to the original Remotive listings.
- [Greenhouse](https://docs.greenhouse.io/job-board.html) and [Lever](https://github.com/lever/postings-api) check specific employer boards. Select either to edit the example IDs. For a board at job-boards.greenhouse.io/stripe use `stripe`. For jobs.lever.co/palantir use `palantir`. Enter up to ten comma-separated IDs per platform.
- Rankings rely on titles, categories, location and inferred experience, with extra weight for confirmed matches. Scout does not assess your résumé or read every job description. An exact posting link, ignoring common tracking parameters, is generally shown once. Different links for the same vacancy may remain separate.
- **Refresh** reuses downloaded feeds for five minutes, Himalayas results for one hour and Remotive results for eight hours. **Source status** shows the last successful fetch and whether cached data was used after a failure.

## Scheduling and privacy

Daily checking runs while Scout is open or at the next launch. To also check while the app is closed, save your first search, then open **Preferences → Background refresh → Enable Windows task**. Leave daily checking on. The optional Windows task runs at 9 AM local time when signed in and requests catch-up after a missed run. Remove the task from the same menu before moving or deleting the folder.

The local server listens at http://127.0.0.1:52743 on this PC. Scout keeps preferences, source caches, links, and job decisions in the unencrypted `data/scout.db` file inside this folder. Keep it private and check your folder sync settings. Close Scout before backing it up. No cloud AI or paid API is configured.
