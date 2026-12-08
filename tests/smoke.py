"""Run against locally served production builds. Optional fixture mode mocks Supabase."""
import os, sys
from playwright.sync_api import sync_playwright
target=sys.argv[1]
fixture='--fixture' in sys.argv
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(viewport={'width':375,'height':812},reduced_motion='reduce')
    sent=[]
    def lead(route):
        if route.request.method=='OPTIONS':
            route.fulfill(status=204,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'apikey,content-type,prefer','Access-Control-Allow-Methods':'POST,OPTIONS'})
        else:
            sent.append(route.request.post_data_json)
            route.fulfill(status=201,headers={'Access-Control-Allow-Origin':'*'})
    if fixture: page.route('https://example.invalid/rest/v1/leads',lead)
    page.goto(target,wait_until='domcontentloaded')
    page.get_by_role('heading',name='Your AI says resolved. Your refund log says otherwise.').wait_for()
    assert page.evaluate('document.documentElement.scrollWidth === innerWidth')
    page.get_by_role('link',name='How it works',exact=True).click()
    assert page.url.endswith('#how')
    page.locator('#faq summary').first.click()
    assert page.locator('#faq details[open]').count()==1
    page.get_by_role('button',name='Reserve my monitoring spot').click()
    assert page.get_by_role('dialog').is_visible()
    if fixture:
        dialog=page.get_by_role('dialog')
        dialog.get_by_role('textbox',name='Work email').fill('TEST@example.invalid')
        dialog.get_by_role('button',name='Get my free reconciliation').click()
        dialog.get_by_text("You're in as a founding user.",exact=False).wait_for()
        assert sent==[{'email':'test@example.invalid','source':'pricing','pricing_tier':'Monitoring'}]
        dialog.get_by_role('textbox',name='Work email').fill('bot@example.invalid')
        dialog.locator('[name=company_website]').evaluate("(e) => e.value = 'spam'")
        dialog.get_by_role('button',name='Get my free reconciliation').click()
        assert len(sent)==1
    else:
        assert page.get_by_role('dialog').get_by_role('button',name='Get my free reconciliation').is_disabled()
        assert page.get_by_text('Preview only. Signups are not open yet.').count()==4
    page.keyboard.press('Escape')
    assert not page.get_by_role('dialog').is_visible()
    page.set_viewport_size({'width':1280,'height':860})
    assert page.evaluate('document.documentElement.scrollWidth === innerWidth')
    if not fixture: page.screenshot(path='/tmp/ledgerline-desktop.png')
    print('PASS: 375/1280 widths, anchor, FAQ, pricing modal, Escape,', 'mock Supabase payload + honeypot' if fixture else 'disabled unconfigured signup')
