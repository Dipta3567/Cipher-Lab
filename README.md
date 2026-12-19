# Team Arceus Cipher Lab

A browser-based lab for learning classical encryption: encrypt and decrypt with the Caesar cipher and the custom Arceus cipher, crack Caesar messages by brute force, and see how every character is transformed.

**🔐 Live demo: [dipta3567.github.io/Cipher-Lab](https://dipta3567.github.io/Cipher-Lab/)** (hosted on GitHub Pages)

The project is a web rewrite of a 2023 Windows console program written in C by Team Arceus. It keeps the original features (team sign-in, the two ciphers and the team member list) and fixes the bugs of the original program.

> **Educational use only.** Both ciphers can be broken in seconds, and the PIN lock only deters casual access on a shared computer. Do not use this project to protect real secrets.

## Features

- **Caesar cipher**: encrypt or decrypt with any whole-number key (keys are reduced to 0–25, so 29 behaves like 3). Output updates live as you type, and an alphabet strip shows how each letter is shifted.
- **Brute-force cracking**: tries all 25 keys, scores each result for how closely it resembles English (letter frequencies plus common words), and highlights the most likely key. Any row can be applied with one click.
- **Arceus cipher**: a keyless cipher that shifts characters at odd positions by +4 and at even positions by +9, wrapping within the 95 printable ASCII characters so the output can always be copied and pasted back. A step-by-step table shows each character's code, shift and result.
- **Round-trip helper**: "Use as message" moves the output into the input box and flips the direction.
- **Team sign-in**: four team members with 4-digit PINs stored as salted SHA-256 hashes. Three wrong PINs lock the form for 30 seconds.
- **Team member records**: add, edit and remove members (name, student ID, section, mobile number), and import or export them as `userdata.txt` in the original program's format.
- **Private by design**: no server, no network requests. All data is kept in the browser's local storage.
- Responsive dark theme, keyboard-accessible tabs and support for reduced motion.

## Tech stack

- HTML, CSS and plain JavaScript (ES2020), with no frameworks, dependencies or build step
- Node.js built-in `assert` module for the test suite

## Getting started

### Prerequisites

- A modern web browser (Chrome, Edge, Firefox or Safari)
- Optional: [Python 3](https://www.python.org/) to serve the files locally
- Optional: [Node.js](https://nodejs.org/) 18 or newer to run the tests

### Installation

Clone the repository. There are no packages to install.

```bash
git clone https://github.com/Dipta3567/Cipher-Lab.git
cd Cipher-Lab
```

### Running the app

**Option 1: open the file directly.** Double-click `index.html`, or open it from the browser's *File → Open* menu.

**Option 2: serve it locally (recommended).**

Windows (PowerShell):

```powershell
python -m http.server 8000
```

macOS / Linux:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000> in a browser.

**Option 3: deploy it.** Because the app is static, the folder can be published as-is on GitHub Pages, Netlify or any static file host.

## Configuration

The app needs no environment variables, API keys or database. Everything is stored in the browser:

| Storage | Key | Contents |
| --- | --- | --- |
| `localStorage` | `arceusLab.pins` | Salted SHA-256 hashes of PINs that members have changed |
| `localStorage` | `arceusLab.lock` | Failed sign-in count and lockout time |
| `localStorage` | `arceusLab.team` | Team member records |
| `localStorage` | `arceusLab.sound` | Sound on/off preference |
| `sessionStorage` | `arceusLab.who` | The member signed in for the current tab |

Settings in the code:

| Setting | Default | Location |
| --- | --- | --- |
| Team members | Dipta, Imam, Mehedi, Muntasir | `MEMBERS` in `team.js` |
| Default PIN | `0000` | `DEMO_PIN` in `team.js` |
| Attempts before lockout | 3 | `MAX_TRIES` in `team.js` |
| Lockout duration | 30 seconds | `LOCK_SECONDS` in `team.js` |
| Maximum team members | 500 | `MAX_MEMBERS` in `app.js` |
| Maximum message length | 20,000 characters | `maxlength` in `index.html` |

## Usage

1. **Sign in.** Select a team member and enter the PIN. On a browser that has not been used before, every PIN is `0000` until it is changed under **Settings**. **Lock** signs out and clears the message boxes.
2. **Caesar cipher.** Choose **Encrypt**, **Decrypt with a key** or **Crack it (try every key)**, then type a message. In crack mode, **Use this key** switches to decryption with the chosen key.
3. **Arceus cipher.** Choose **Encrypt** or **Decrypt** and type a message. The table lists each character's transformation and marks characters that the original 2023 program would have corrupted.
4. **Team data.** Add members with the form, load sample members with **Add demo members** (fictional data), or use **Import userdata.txt** and **Download userdata.txt**.
5. **Settings.** Change the signed-in member's PIN, or use **Clear everything** to remove all data the app has stored in the browser.

## Running the tests

```bash
node tests/ciphers.test.js
```

The suite has 23 tests and needs no extra packages. It covers:

- Caesar encryption and decryption round trips for keys −100 to 100, known answers, and output identical to the original C program for keys 0–26 (over 600 cases recorded from the compiled C code in `tests/original-c-outputs.json`)
- A JavaScript copy of the original C logic, checked byte-for-byte against the recorded outputs, bugs included
- Brute-force key detection on English sentences for every key
- Arceus round trips with new lines, accented characters and emoji, printable output for printable input, and compatibility with messages the original program produced
- SHA-256 against Node's `crypto` module, PIN checks, the lockout timer and its upper limit
- Member validation, `userdata.txt` reading and writing (including the original format with blank lines and Windows line endings), and recovery from damaged saved data

The tests were run with Node.js 22 on Windows 11. The app was checked manually in a Chromium-based browser on Windows; other browsers and operating systems have not been tested.

## Project structure

```
.
├── index.html                       # Page layout
├── styles.css                       # Styling (dark theme, responsive, reduced motion)
├── ciphers.js                       # Caesar, brute force, Arceus, and a copy of the original C logic
├── team.js                          # SHA-256, PIN checks, lockout, member validation, userdata.txt format
├── app.js                           # UI logic: screens, tabs, live output, tables, storage
├── tests/
│   ├── ciphers.test.js              # Test suite
│   └── original-c-outputs.json      # Outputs recorded from the original C program
├── LICENSE
└── README.md
```

`ciphers.js` and `team.js` have no DOM access and load both in the browser (as `window.Ciphers` and `window.Team`) and in Node through `require`.

## Improvements over the original C program

The original console program had a number of defects that this version fixes, including:

- **Caesar decryption was wrong for keys above 26**, and negative keys broke encryption, because C's `%` operator keeps the sign. Keys are now normalised to 0–25.
- **The Arceus cipher produced unprintable characters** (for example DEL, or bytes outside ASCII for `w`–`z`), so some messages could not be copied back and decrypted. The cipher now wraps within printable ASCII while giving identical output wherever the original output was printable.
- **File handling crashes**: missing `userdata.txt` or `password.txt` files were not handled, the read loop ran one line past the end, and a 1 MB array on the stack risked a stack overflow.
- **Adding members overwrote the saved list**, because the file was opened in write mode instead of append mode.
- **Buffer overflows and input bugs**: more than 100 members overflowed a fixed array, mobile numbers were stored as integers (losing leading zeros), and long inputs spilled into the next prompt.
- **PIN issues**: PINs were read as numbers (so `0123` also accepted `123`), stored in plain text, and the sign-in code was duplicated for each member.
- **Menu issues**: an invalid menu choice exited the program, and navigation used unbounded recursion.
- **Portability**: the program depended on `conio.h` and `windows.h`, and newer GCC versions reject it due to missing headers and undeclared functions.

## Design decisions

- **Caesar** shifts only the letters A–Z and a–z. Digits, punctuation, accented letters and emoji are left unchanged.
- **Brute force** lists keys 1–25. Key 26 (identical to key 0) is omitted.
- **Arceus** counts positions over every character, including spaces and new lines, as the original did. Characters outside printable ASCII are left unchanged but still count as a position.
- **The step table** shows the first 80 characters of a message.
- **Lockout** waits 30 seconds after 3 wrong PINs instead of exiting. A saved lockout never exceeds 30 seconds from the current time, so a changed system clock cannot lock the form for longer.
- **Mobile numbers** accept digits with an optional leading `+`, spaces and dashes, with 6 to 15 digits in total.

## Troubleshooting

| Problem | Solution |
| --- | --- |
| Forgotten PIN | Open the browser's developer tools and delete the `arceusLab.pins` key from local storage, or clear the site's data. Every PIN returns to `0000`. |
| "Try again in N seconds" | Three wrong PINs were entered. Wait for the countdown (at most 30 seconds). |
| `python` is not recognised (Windows) | Install Python 3 from python.org and select "Add to PATH", or open `index.html` directly. |
| "Copy didn't work here" message | The browser refused clipboard access. Serve the folder over `http://localhost` instead of opening the file directly, or select the output and copy it manually. |
| Data missing in another browser | Data is stored per browser and per site address. `file://` and `http://localhost:8000` keep separate data. |

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.
