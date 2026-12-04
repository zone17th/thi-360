"""Fixed keyboard gestures for one foreground Edge window on the dedicated hosted AT runner."""
import ctypes as ct
from ctypes import wintypes as wt
import os
import json
from pathlib import Path
import sys
import time

if (os.name != "nt" or os.getenv("GITHUB_REPOSITORY") != "zone17th/thi-360"
        or os.getenv("RUNNER_ENVIRONMENT") != "github-hosted"
        or os.getenv("GITHUB_REF") != "refs/heads/ci/UNI-3017-at-6e93aefc"):
    raise SystemExit("Hosted AT desktop only")
sys.stdout.reconfigure(encoding="utf-8")
title, action = sys.argv[1:]
if not title.strip():
    raise SystemExit("Missing test title")

u, k = ct.windll.user32, ct.windll.kernel32
u.GetForegroundWindow.restype = wt.HWND
u.GetWindowThreadProcessId.argtypes = [wt.HWND, ct.POINTER(wt.DWORD)]
u.GetWindowTextW.argtypes = [wt.HWND, wt.LPWSTR, ct.c_int]
k.OpenProcess.argtypes = [wt.DWORD, wt.BOOL, wt.DWORD]
k.OpenProcess.restype = wt.HANDLE
k.QueryFullProcessImageNameW.argtypes = [wt.HANDLE, wt.DWORD, wt.LPWSTR, ct.POINTER(wt.DWORD)]
k.CloseHandle.argtypes = [wt.HANDLE]
u.GetClipboardSequenceNumber.restype = wt.DWORD
u.GetClipboardData.argtypes = [wt.UINT]
u.GetClipboardData.restype = wt.HANDLE
k.GlobalLock.argtypes = [wt.HANDLE]
k.GlobalLock.restype = ct.c_void_p
k.GlobalUnlock.argtypes = [wt.HANDLE]
k.GlobalSize.argtypes = [wt.HANDLE]
k.GlobalSize.restype = ct.c_size_t

k.ProcessIdToSessionId.argtypes = [wt.DWORD, ct.POINTER(wt.DWORD)]
k.ProcessIdToSessionId.restype = wt.BOOL

def image_path(pid):
    handle = k.OpenProcess(0x1000, False, pid)
    filename, size = ct.create_unicode_buffer(4096), wt.DWORD(4096)
    try:
        if not handle or not k.QueryFullProcessImageNameW(handle, 0, filename, ct.byref(size)):
            raise SystemExit("Cannot identify desktop process")
        return Path(filename.value)
    finally:
        if handle:
            k.CloseHandle(handle)

def start_ticks(pid):
    handle = k.OpenProcess(0x1000, False, pid)
    times = [wt.FILETIME() for _ in range(4)]
    k.GetProcessTimes.argtypes = [wt.HANDLE] + [ct.POINTER(wt.FILETIME)] * 4
    try:
        if not handle or not k.GetProcessTimes(handle, *(ct.byref(t) for t in times)):
            raise SystemExit("Start identity unavailable")
        return str(504911232000000000 + (times[0].dwHighDateTime << 32) + times[0].dwLowDateTime)
    finally:
        if handle:
            k.CloseHandle(handle)

def session(pid):
    out = wt.DWORD()
    if not k.ProcessIdToSessionId(pid, ct.byref(out)) or not out.value:
        raise SystemExit("No interactive session")
    return out.value

def guard():
    window = u.GetForegroundWindow()
    pid, text = wt.DWORD(), ct.create_unicode_buffer(1024)
    u.GetWindowThreadProcessId(window, ct.byref(pid))
    u.GetWindowTextW(window, text, len(text))
    official = Path(os.environ["ProgramFiles(x86)"]) / "Microsoft/Edge/Application/msedge.exe"
    narrator = int(os.environ["UIBASE_NARRATOR_PID"])
    expected_edge = os.getenv("UIBASE_CONTEXT_EDGE_PID")
    if (start_ticks(narrator) != os.environ["UIBASE_NARRATOR_START"] or
            (expected_edge is not None and str(pid.value) != expected_edge) or
            not window or image_path(pid.value) != official or
            image_path(narrator) != Path(os.environ["windir"]) / "System32/Narrator.exe" or
            not session(pid.value) == session(narrator) == session(os.getpid()) or
            not (text.value == title or text.value.startswith(title + " - ")) or u.GetForegroundWindow() != window):
        raise SystemExit("Unexpected Narrator session or foreground Edge window")

def chord(keys):
    guard()
    pressed = []
    try:
        for key in keys:
            u.keybd_event(key, 0, int(key in {0x2D, 0x24, 0x27, 0x28}), 0)
            pressed.append(key)
        time.sleep(.045)
    finally:
        for key in reversed(pressed):
            u.keybd_event(key, 0, 2 | int(key in {0x2D, 0x24, 0x27, 0x28}), 0)

def clipboard(clear=False, receipt=False):
    guard()
    if not u.OpenClipboard(None):
        if clear:
            raise SystemExit("Could not clear AT clipboard")
        return ""
    try:
        if clear:
            if not u.EmptyClipboard():
                raise SystemExit("Could not clear clipboard")
            return u.GetClipboardSequenceNumber() if receipt else ""
        data = u.GetClipboardData(13)
        if not data or k.GlobalSize(data) > 16384:
            return ""
        ptr = k.GlobalLock(data)
        if not ptr:
            return ""
        try:
            phrase = ct.wstring_at(ptr, k.GlobalSize(data) // 2).split("\x00", 1)[0]
            return (phrase, u.GetClipboardSequenceNumber()) if receipt else phrase
        finally:
            k.GlobalUnlock(data)
    finally:
        u.CloseClipboard()

if action == "PassKeys":
    # Standard Narrator keyboard layout: Pass keys to application. No toggle or replay.
    chord([0x2D, 0x33])
elif action == "CopyProductSpeech":
    cleared = clipboard(clear=True, receipt=True)
    if not cleared:
        raise SystemExit("Clipboard generation unavailable")
    chord([0x2D, 0x11, ord("X")])
    for _ in range(20):
        time.sleep(.1)
        # Request CF_UNICODETEXT before sampling the generation; delayed rendering may occur on read.
        sample = clipboard(receipt=True)
        if sample and sample[0] and sample[1] and sample[1] != cleared:
            print(json.dumps(dict(phrase=sample[0], cleared=cleared, observed=sample[1])))
            break
    else:
        raise SystemExit("No fresh Narrator clipboard receipt")
elif action == "ReadStationItem":
    if title != "UNI-3017 AT station":
        raise SystemExit("Read item is restricted to the station")
    chord([0x2D, 0x65])  # Narrator (Insert) + numeric keypad 5: Read item.
elif action == "CopyLastSpeech":
    clipboard(clear=True)
    chord([0x2D, 0x11, ord("X")])
    for _ in range(20):
        time.sleep(.1)
        phrase = clipboard()
        if phrase:
            print(phrase)
            break
    else:
        raise SystemExit("Narrator produced no clipboard speech receipt")
else:
    keys = {"Tab":[9], "ShiftTab":[0x10,9], "Enter":[13], "Escape":[27], "ArrowDown":[0x28],
            "Home":[0x11,0x24], "D":[68], "H":[72], "T":[84], "TableRight":[0x11,0x12,0x27]}
    chord(keys[action])
