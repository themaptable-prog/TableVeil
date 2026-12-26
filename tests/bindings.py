"""Exercise the camera editor and custom controls through a browser."""
import math
from camera import legacy, near, seam, translation
from testbase import launch, load, sync_playwright

with sync_playwright() as pw:
    b = launch(pw)
    c = b.new_context(viewport={"width":1100, "height":720}, service_workers="block")
    c.route("**/*", seam)
    c.add_init_script("""if (!localStorage.getItem('tableveil.prefs'))
        localStorage.setItem('tableveil.prefs',JSON.stringify({
          opts:{camera:{mouseGain:1},quality:'low',reducedMotion:true}
        }))""")
    p = load(c)
    p.set_default_timeout(13000)
    errors = []
    p.on("pageerror", lambda e: errors.append(e.stack))
    js = p.evaluate
    def enter():
        p.locator('#lobby [data-a="continue"]').click()
        p.locator('#hud [data-a="menu"]').wait_for()
        js("check.setup()")
        js("v=>check.view.setCam(v)", legacy)
    def click(a):
        p.locator(f'[data-a="{a}"]:visible').first.click()
    def select(field, value):
        p.select_option(f'select[data-f="bind.{field}"]', value)
    def gain(field):
        return p.locator(f'input[data-f="nav.{field}Gain"]')
    def config():
        return js("check.view.navigation()")
    enter()
    p.mouse.click(550,360)
    click("focusLock")
    click("focusUnlock")
    assert js("check.view.snap().mode==='free'")
    js("check.act('camera')")
    for key, expected in [('mouse',3),('wheel',1)]:
        assert float(gain(key).input_value()) == expected
        assert gain(key).get_attribute("max") == "8"
    gain('mouse').fill("8")
    gain('wheel').fill("2")
    p.select_option('[data-f="nav.device"]','mouse')
    assert config()['mouseGain']==8 and config()['wheelGain']==2
    click("bindings")
    click("binding:keyboard")
    click("binding:record")
    p.keyboard.press('i')
    assert "move/KeyI" not in config()["bindings"]
    select("add","forward")
    select("add","lift")
    assert config()["bindings"]["move/KeyI"]==["forward","lift"]
    select("layout","view")
    assert not config()["bindings"].get("view/KeyI")
    select("layout","move")
    click("binding:record")
    p.keyboard.press('Shift+k')
    assert p.locator('[data-f="bind.id"]').input_value()=='Shift+KeyK'
    select('add','grid')
    click("binding:mouse")
    cd = c.new_cdp_session(p)
    def button():
        for t in ['mousePressed','mouseReleased']:
            cd.send("Input.dispatchMouseEvent",dict(type=t,button="back",x=490,y=340,clickCount=1))
    click("binding:record")
    button()
    assert p.locator('[data-f="bind.id"]').input_value()=='Mouse3'
    select('add','cameraKey')
    select('id','extra4Y')
    select('add','lift')
    assert config()["bindings"]["move/extra4Y"]==["lift"]
    p.set_viewport_size({"width":320,"height":568})
    assert js("document.querySelector('.binding-editor').scrollWidth<=document.querySelector('.binding-editor').clientWidth+2")
    p.set_viewport_size({"width":1100,"height":720})
    p.reload()
    enter()
    assert config()["bindings"]["move/KeyI"]==["forward","lift"]
    assert config()["mouseGain"]==8 and config()["wheelGain"]==2
    assert config()["bindings"]["move/Shift+KeyK"]==["grid"]
    p.keyboard.down("i")
    p.wait_for_function("check.view.snap().pos[1] > 6.05")
    p.keyboard.up("i")
    x,y,z = translation(js("check.view.snap()"))
    assert y>0 and z<0
    near(y,-z)
    js("v=>check.view.setCam(v)", legacy)
    p.mouse.move(490,340)
    p.mouse.wheel(0,100)
    p.wait_for_function("check.view.snap().pos[2]>10.70")
    p.wait_for_timeout(400)
    near(math.dist(translation(js("check.view.snap()")), [0,0,0]),0.84)
    js("v=>check.view.setCam(v)", legacy)
    for t,y0 in [('mousePressed',340),('mouseMoved',300),('mouseReleased',300)]:
        cd.send("Input.dispatchMouseEvent",dict(type=t,button="forward",buttons=0 if t=='mouseReleased' else 16,x=490,y=y0,clickCount=1))
    p.wait_for_function("check.view.snap().pos[1]>9.15")
    button()
    assert p.locator(".camera-key small:visible").inner_text()=="View"
    click("cameraKey")
    js("check.act('cameraQuick')")
    click("bindings")
    click("binding:keyboard")
    select("id","KeyI")
    click("binding:restore")
    assert 'move/KeyI' not in config()['bindings']
    click("camera")
    click("cameraReset")
    assert config()["bindings"]=={} and config()["mouseGain"]==3 and config()["wheelGain"]==1
    assert not errors, errors
    print("Focus, migration, combined key, extra button press and drag, separate wheel, reload and resets passed.")
    b.close()
