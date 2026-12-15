import {chromium,expect} from "@playwright/test"
import {randomUUID} from "node:crypto"
import assert from "node:assert/strict"
const url=process.env.LAB_URL
assert.ok(url,"Set LAB_URL to a disposable classroom")
const catalog=await (await fetch(url+"/api/school/catalog")).json()
const steps=catalog.lessons.filter(x=>x.beginner_step)
assert.equal(steps.length,12)
for(const [i,x] of steps.entries()){
 assert.equal(x.beginner_step,i+1)
 assert.equal(x.body.split("\n\n").length,3)
 assert.equal(JSON.parse(x.options_json).length,3)
 assert.ok(!("answer" in x))
}
const browser=await chromium.launch({channel:"chrome"})
try{
const page=await browser.newPage()
page.setDefaultTimeout(6500)
page.on("dialog",d=>d.accept())
const click=name=>page.getByRole("button",{name,exact:true}).first().click()
await page.goto(url)
await click("Learn")
await click("Start here")
await expect(page.getByText("Run your first sketch",{exact:true})).toBeVisible()
await page.getByLabel("Beginner lesson").selectOption("5")
await page.getByLabel("Lesson language").selectOption("1")
await expect(page.locator(".firstLab")).toContainText("மாற்றுங்கள்")
await click("Open Blink an LED")
await expect(page.locator(".console pre")).toContainText("Move the LED from D13 to D12")
await click("Learn")
await expect(page.getByLabel("Beginner lesson")).toHaveValue("5")
await page.getByLabel("Lesson language").selectOption("2")
await expect(page.locator(".firstLab")).toContainText("maathunga")
await click("Account")
await click("Create account")
await page.getByPlaceholder("Display name").fill("Beginner")
await page.getByPlaceholder("Email address").fill(randomUUID()+"@example.test")
await page.getByPlaceholder("Password",{exact:false}).fill(randomUUID())
await click("Register")
await page.getByLabel("Beginner lesson").selectOption("1")
const options=page.locator(".firstLab button.choice")
await options.nth(0).click()
await expect(page.locator(".firstLab [role=status]")).toContainText("Try again")
for(const [i,index] of [1,0,2,1,0,2,1,0,2,1,0,2].entries()){
 if(i)await click("Next lesson")
 await options.nth(index).click()
 await expect(page.locator(".firstLab [role=status]")).toContainText("Correct.")
}
await click("View your certificate")
await expect(page.locator(".certificate")).toContainText("Arduino & IoT for beginners")
console.log("12 lessons, languages, lab return, retry and certificate passed")
}finally{await browser.close()}
