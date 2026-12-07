"""Read actual Orca utterances while using the private learner UI. Input is a disposable login."""
import json
import re
import subprocess
import sys
import time
import uuid
from pathlib import Path
from urllib.parse import urlsplit
from xml.etree import ElementTree as ET

from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import Select

origin = 'http://127.0.0.1:23104'
speech = Path('/tmp/speechd-debug/espeak-ng.log')

def wait(check, label, seconds=15):
    until = time.monotonic() + seconds
    while time.monotonic() < until:
        value = check()
        if value: return value
        time.sleep(.08)
    raise RuntimeError(label)

def key(name):
    subprocess.run(['xdotool','key','--clearmodifiers',name],check=True)

def count_spoken(offset, phrase):
    with speech.open('rb') as stream:
        stream.seek(offset)
        records = re.findall(r'Requested data: \|(<speak>.*?</speak>)\|',stream.read().decode('utf8',errors='replace'),re.S)
    return sum(' '.join(''.join(ET.fromstring(r).itertext()).split()).casefold().count(phrase.casefold()) for r in records)

options = Options()
for arg in ['--no-sandbox','--force-renderer-accessibility','--disable-background-networking',
            '--disable-component-update','--disable-sync','--disable-extensions','--no-first-run',
            '--password-store=basic','--window-size=1440,900','--lang=en-US']:
    options.add_argument(arg)
options.binary_location='/usr/bin/chromium'
with webdriver.Chrome(service=Service('/usr/bin/chromedriver'),options=options) as d:
    account=json.load(sys.stdin)
    d.get(origin+'/login')
    status=d.execute_async_script("""
        const [username,password,done]=arguments;
        fetch('/api/v1/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({identifier:username,password})}).then(r=>done(r.status),()=>done(0));
    """,account['username'],account['password'])
    del account
    assert status==200,'learner login'
    admitted=d.execute_async_script("""
        const done=arguments[0];
        fetch('/api/v1/me/support/intake-state').then(async r=>done(r.ok && (await r.json()).intakeAllowed===true),()=>done(false));
    """)
    if not admitted:raise RuntimeError('allocated learner did not obtain web intake admission')
    def viewport(width):
        d.execute_cdp_cmd('Emulation.setDeviceMetricsOverride',dict(width=width,height=820,deviceScaleFactor=1,mobile=False))
    def no_overflow(width):
        assert d.execute_script('return innerWidth===arguments[0] && document.documentElement.scrollWidth<=innerWidth',width),'horizontal overflow'
    def focus(el):d.execute_script('arguments[0].focus()',el)
    def has_focus(el):return d.execute_script('return document.activeElement===arguments[0]',el)
    def find(css):return wait(lambda:next(iter(d.find_elements(By.CSS_SELECTOR,css)),None),css,35)
    def activate(el):focus(el);key('Return')
    d.add_cookie(dict(name='thi360_locale',value='en',path='/'))
    viewport(320);d.get(origin+'/account/support/new')
    category=find('form select');send=find('form button[type=submit]');wait(send.is_enabled,'ready form')
    subprocess.run(['xdotool','keydown','Insert','key','--repeat','2','--delay','90','a','keyup','Insert'],check=True)
    focus(send);time.sleep(.6);offset=speech.stat().st_size;key('Return')
    wait(lambda:has_focus(category),'first invalid field focus')
    wait(lambda:count_spoken(offset,'Issue type'),'spoken category')
    wait(lambda:count_spoken(offset,'Complete this required field'),'spoken validation error')
    assert category.get_attribute('aria-invalid')=='true'
    error_id=category.get_attribute('aria-describedby')
    assert d.find_element(By.ID,error_id).text.startswith('Complete this required field.')
    Select(category).select_by_value('OTHER')
    offset=speech.stat().st_size;key('Tab');body=find('form textarea')
    wait(lambda:has_focus(body),'description focus');wait(lambda:count_spoken(offset,'Description'),'spoken description')
    title='Reader fixture '+str(uuid.uuid4());body.send_keys(title);no_overflow(320);activate(send)
    wait(lambda:'/account/support/new' not in d.current_url,'open recorded ticket',30)
    ticket=str(uuid.UUID(urlsplit(d.current_url).path.rsplit('/',1)[-1]))
    find('main ol li');refresh=wait(lambda:next((b for b in d.find_elements(By.TAG_NAME,'button') if b.text=='Refresh'),None),'refresh')
    phrase='There is a new message'
    counts=[]
    for i in (1,2):
        marker='Synthetic update '+str(i)
        status=d.execute_async_script("""
            const [id,text,done]=arguments;
            const csrf=document.cookie.split('; ').find(c=>c.startsWith('thi360_xsrf='))?.slice(12);
            fetch('/api/v1/me/support/tickets/'+id+'/messages',{method:'POST',
              headers:{'Content-Type':'application/json','x-xsrf-token':decodeURIComponent(csrf||'')},
              body:JSON.stringify({messageKey:crypto.randomUUID(),text,fileIds:[]})}).then(r=>done(r.status),()=>done(0));
        """,ticket,marker)
        assert status==200,'record a public update'
        focus(refresh);time.sleep(.45);offset=speech.stat().st_size;key('Return')
        wait(lambda:any(marker in e.text for e in d.find_elements(By.CSS_SELECTOR,'main ol li')),'new message in conversation')
        wait(lambda:count_spoken(offset,phrase),'spoken new message')
        assert not count_spoken(offset,marker),'announced the message body'
        d.execute_script('performance.clearResourceTimings()');key('Return')
        wait(lambda:d.execute_script("return performance.getEntriesByType('resource').some(e=>new URL(e.name).pathname===arguments[0])",'/api/v1/me/support/tickets/'+ticket+'/messages'),'unchanged read completed')
        time.sleep(1.2);counts.append(count_spoken(offset,phrase))
    assert counts==[1,1],('duplicate or missing announcement',counts)
    views=[]
    for width,locale,state in [(320,'en','New'),(1280,'vi','Mới')]:
        viewport(width);d.add_cookie(dict(name='thi360_locale',value=locale,path='/'))
        d.get(origin+'/account/support?state=NEW');row=find('#request-'+ticket)
        link=row.find_element(By.TAG_NAME,'a')
        assert link.text==title+' · '+ticket,'short title and ticket ID on learner card'
        assert row.find_element(By.CSS_SELECTOR,'[data-tone]').text==state,'localized ticket state'
        no_overflow(width);activate(link)
        header=find('header[data-slot=detail-header]');back=header.find_element(By.TAG_NAME,'a')
        assert back.get_attribute('href')==origin+'/account/support?state=NEW#request-'+ticket,'return link with state and ticket'
        no_overflow(width);activate(back);row=find('#request-'+ticket)
        wait(lambda:has_focus(row.find_element(By.TAG_NAME,'a')),'focus on originating row')
        views.append(dict(width=width,locale=locale,focusedRow=ticket,state=state))
    print('READER '+json.dumps(dict(ticket=ticket,reader='Orca',browser=d.capabilities['browserVersion'],
          formOrder=['Issue type','Description'],validationSpoken=True,newMessageAnnouncements=counts,viewports=views)),flush=True)
