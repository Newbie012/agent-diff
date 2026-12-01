import { describe, expect, test } from "@effect/vitest"
import { TestDriver } from "../index.ts"
import { ACCEPT_TITLE, INVITATIONS, MAIL_TITLE, MODEL_TITLE, WIDE, between, headerOf, opened, railOf, short } from "./fixture.ts"

describe("when a reviewer opens a stack of three pull requests in the terminal", () => {
  test("then the layers rail lists the ticket with a sublayer for each of its pull requests", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await opened(driver)

    // ACT
    await driver.screen.open(WIDE)

    // ASSERT
    const rail = railOf(await driver.screen.getFrame())
    expect(rail).toContain(`1 ${INVITATIONS}`)
    expect(rail).toContain(`1.1 ${MODEL_TITLE}`)
    expect(rail).toContain(`1.2 ${MAIL_TITLE}`)
    expect(rail).toContain(`2 ${ACCEPT_TITLE}`)
  })

  test("then each sublayer in the rail lists the files its own pull request changes", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await opened(driver)

    // ACT
    await driver.screen.open(WIDE)

    // ASSERT
    const rail = railOf(await driver.screen.getFrame())
    const model = between(rail, `1.1 ${MODEL_TITLE}`, `1.2 ${MAIL_TITLE}`)
    const mail = between(rail, `1.2 ${MAIL_TITLE}`, `2 ${ACCEPT_TITLE}`)
    expect(model).toContain("invite.test.ts")
    expect(model).toContain("invite.ts")
    expect(model).not.toContain("mail.ts")
    expect(mail).toContain("invite.test.ts")
    expect(mail).toContain("mail.ts")
  })

  test("then the rail names the commits each sublayer runs between", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await opened(driver)

    // ACT
    await driver.screen.open(WIDE)

    // ASSERT
    const [first, second, third] = stack.commits
    const rail = railOf(await driver.screen.getFrame())
    expect(between(rail, `1.2 ${MAIL_TITLE}`, `2 ${ACCEPT_TITLE}`)).toContain(`${short(first)}..${short(second)}`)
    expect(between(rail, `2 ${ACCEPT_TITLE}`, "\n\n")).toContain(`${short(second)}..${short(third)}`)
  })

  test("then the diff of sublayer 1.1 shows the test whole, as the first pull request wrote it", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await opened(driver)

    // ACT
    await driver.screen.open(WIDE)

    // ASSERT
    const frame = await driver.screen.getFrame()
    expect(headerOf(frame)).toContain("src/invite.test.ts")
    expect(frame).toContain('expect(invite("a@b.c")).toBeDefined()')
    expect(frame).not.toContain("toHaveLength(1)")
    expect(frame).not.toContain("changed lines")
  })

  test("then the diff of sublayer 1.2 shows the edit the second pull request made to the test", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await opened(driver)
    await driver.screen.open(WIDE)

    // ACT
    await driver.screen.pressKeys(["]", "]"])

    // ASSERT
    const frame = await driver.screen.getFrame()
    expect(headerOf(frame)).toContain("src/invite.test.ts")
    expect(headerOf(frame)).toContain("in layer 1.2")
    expect(frame).toContain('expect(invite("a@b.c")).toBeDefined()')
    expect(frame).toContain('expect(invite("a@b.c").email).toBe("a@b.c")')
    expect(frame).toContain("expect(sent()).toHaveLength(1)")
  })

  test("then the diff header names the commits of the sublayer the reviewer reads", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    const stack = await opened(driver)
    await driver.screen.open(WIDE)

    // ACT
    await driver.screen.pressKeys(["]", "]"])

    // ASSERT
    const [first, second] = stack.commits
    expect(headerOf(await driver.screen.getFrame())).toContain(`${short(first)}..${short(second)}`)
  })

  test("then files mode shows the test as the branch's final diff writes it", async () => {
    // ARRANGE
    await using driver = await TestDriver.create()
    await opened(driver)
    await driver.screen.open(WIDE)

    // ACT
    await driver.screen.pressKeys(["s"])

    // ASSERT
    const frame = await driver.screen.getFrame()
    expect(headerOf(frame)).toContain("src/invite.test.ts")
    expect(frame).toContain('expect(invite("a@b.c").email).toBe("a@b.c")')
    expect(frame).not.toContain("toBeDefined()")
  })
})
