import { expect, test } from "@playwright/test";

test.describe("tests non fonctionnels : sécurité et accessibilité", () => {
  test("sécurité : contrôle d'accès HTTP et cookie HttpOnly", async ({
    page,
    context,
  }) => {
    // 1. Route API protégée sans session -> 401 JSON (pas de redirection 200 HTML)
    const unauthApi = await page.request.get("/api/loans");
    expect(unauthApi.status()).toBe(401);

    // 2. Page protégée sans session -> redirige vers /login
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);

    // 3. Connexion en membre et vérification du flag HttpOnly sur le cookie de session
    const loginRes = await page.request.post("/api/auth/login", {
      data: {
        email: "camille@bibliotheque.local",
        password: "Motdepasse1!",
      },
    });
    expect(loginRes.status()).toBe(200);

    const cookies = await context.cookies();
    const sessionCookie = cookies.find((c) => c.name === "library-session");
    expect(sessionCookie).toBeDefined();
    expect(sessionCookie?.httpOnly).toBe(true);

    // 4. Un membre ne peut pas accéder aux endpoints admin -> 403
    const adminRes = await page.request.get("/api/admin/loans");
    expect(adminRes.status()).toBe(403);
    const statsRes = await page.request.get("/api/stats");
    expect(statsRes.status()).toBe(403);
  });

  test("accessibilité : structure sémantique, labels et navigation clavier", async ({
    page,
  }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByLabel("Mot de passe")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Se connecter" }),
    ).toBeVisible();

    // Navigation clavier sur les champs du formulaire
    await page.getByLabel("Email").focus();
    await expect(page.getByLabel("Email")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Mot de passe")).toBeFocused();

    // Vérification sur /register
    await page.goto("/register");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByLabel("Nom")).toBeVisible();
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByLabel("Mot de passe")).toBeVisible();
  });
});
