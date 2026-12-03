"""Fixed keyboard gestures for one foreground Edge window on the dedicated hosted AT runner."""
import ctypes as ct
from ctypes import wintypes as wt
import os
from pathlib import Path
import sys
import time

if (os.name != "nt" or os.getenv("GITHUB_REPOSITORY") != "zone17th/thi-360"
        or os.getenv("RUNNER_ENVIRONMENT") != "github-hosted"):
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
u.GetClipboardData.argtypes = [wt.UINT]
u.GetClipboardData.restype = wt.HANDLE
k.GlobalLock.argtypes = [wt.HANDLE]
k.GlobalLock.restype = ct.c_void_p
k.GlobalUnlock.argtypes = [wt.HANDLE]
k.GlobalSize.argtypes = [wt.HANDLE]
k.GlobalSize.restype = ct.c_size_t

def guard():
    window = u.GetForegroundWindow()
    pid, text = wt.DWORD(), ct.create_unicode_buffer(1024)
    u.GetWindowThreadProcessId(window, ct.byref(pid))
    u.GetWindowTextW(window, text, len(text))
    handle = k.OpenProcess(0x1000, False, pid)
    filename, size = ct.create_unicode_buffer(4096), wt.DWORD(4096)
    try:
        if not handle or not k.QueryFullProcessImageNameW(handle, 0, filename, ct.byref(size)):
            raise SystemExit("Cannot identify active application")
    finally:
        if handle:
            k.CloseHandle(handle)
    official = Path(os.environ["ProgramFiles(x86)"]) / "Microsoft/Edge/Application/msedge.exe"
    if Path(filename.value) != official or not (text.value == title or text.value.startswith(title + " - ")):
        raise SystemExit("Foreground control is not the expected test page in installed Edge")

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

def clipboard(clear=False):
    guard()
    if not u.OpenClipboard(None):
        if clear:
            raise SystemExit("Could not clear AT clipboard")
        return ""
    try:
        if clear:
            if not u.EmptyClipboard():
                raise SystemExit("Could not clear clipboard")
            return ""
        data = u.GetClipboardData(13)
        if not data or k.GlobalSize(data) > 16384:
            return ""
        ptr = k.GlobalLock(data)
        if not ptr:
            return ""
        try:
            return ct.wstring_at(ptr)
        finally:
            k.GlobalUnlock(data)
    finally:
        u.CloseClipboard()

if action == "ReadStationItem":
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
