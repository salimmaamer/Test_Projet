import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { borrowBook, renewLoan, returnBook } from "@/lib/loans";
import { createReservation } from "@/lib/reservations";

describe("tests d'intégration avec base de données réelle (SQLite)", () => {
  const suffix = `dbint-${Date.now()}`;
  let member1Id = "";
  let member2Id = "";
  let bookId = "";

  beforeAll(async () => {
    const [u1, u2, book] = await Promise.all([
      prisma.user.create({
        data: {
          name: "Intégration Membre 1",
          email: `${suffix}-m1@test.local`,
          passwordHash: "hash-test",
          role: "MEMBRE",
        },
      }),
      prisma.user.create({
        data: {
          name: "Intégration Membre 2",
          email: `${suffix}-m2@test.local`,
          passwordHash: "hash-test",
          role: "MEMBRE",
        },
      }),
      prisma.book.create({
        data: {
          title: `Livre Intégration ${suffix}`,
          author: "Auteur Test",
          totalCopies: 1,
          availableCopies: 1,
        },
      }),
    ]);
    member1Id = u1.id;
    member2Id = u2.id;
    bookId = book.id;
  });

  afterAll(async () => {
    await prisma.reservation.deleteMany({ where: { bookId } });
    await prisma.loan.deleteMany({ where: { bookId } });
    await prisma.book.deleteMany({ where: { id: bookId } });
    await prisma.user.deleteMany({
      where: { id: { in: [member1Id, member2Id] } },
    });
    await prisma.$disconnect();
  });

  it("enregistre un emprunt et décrémente availableCopies en base", async () => {
    const loan = await borrowBook(member1Id, bookId);
    expect(loan.userId).toBe(member1Id);
    expect(loan.bookId).toBe(bookId);
    expect(loan.returnedAt).toBeNull();

    const bookInDb = await prisma.book.findUniqueOrThrow({
      where: { id: bookId },
    });
    expect(bookInDb.availableCopies).toBe(0);
  });

  it("crée une réservation WAITING puis la passe READY au retour du livre", async () => {
    const reservation = await createReservation(member2Id, bookId);
    expect(reservation.status).toBe("WAITING");

    const activeLoan = await prisma.loan.findFirstOrThrow({
      where: { userId: member1Id, bookId, returnedAt: null },
    });
    await returnBook(member1Id, "MEMBRE", activeLoan.id);

    const updatedBook = await prisma.book.findUniqueOrThrow({
      where: { id: bookId },
    });
    expect(updatedBook.availableCopies).toBe(1);

    const updatedReservation = await prisma.reservation.findUniqueOrThrow({
      where: { id: reservation.id },
    });
    expect(updatedReservation.status).toBe("READY");
    expect(updatedReservation.readyUntil).not.toBeNull();
  });

  it("réserve l'emprunt au membre prioritaire et marque la réservation FULFILLED", async () => {
    await expect(borrowBook(member1Id, bookId)).rejects.toThrow(
      "RESERVED_FOR_ANOTHER",
    );

    const loan2 = await borrowBook(member2Id, bookId);
    expect(loan2.userId).toBe(member2Id);

    const fulfilledReservation = await prisma.reservation.findFirstOrThrow({
      where: { userId: member2Id, bookId },
    });
    expect(fulfilledReservation.status).toBe("FULFILLED");
  });

  it("prolonge l'échéance de 7 jours et restitue le stock au retour", async () => {
    const activeLoan = await prisma.loan.findFirstOrThrow({
      where: { userId: member2Id, bookId, returnedAt: null },
    });
    const beforeDue = activeLoan.dueDate.getTime();

    const renewed = await renewLoan(member2Id, "MEMBRE", activeLoan.id);
    expect(renewed.renewCount).toBe(1);
    expect(renewed.dueDate.getTime() - beforeDue).toBe(
      7 * 24 * 60 * 60 * 1000,
    );

    const returned = await returnBook(member2Id, "MEMBRE", activeLoan.id);
    expect(returned.returnedAt).not.toBeNull();

    const bookInDb = await prisma.book.findUniqueOrThrow({
      where: { id: bookId },
    });
    expect(bookInDb.availableCopies).toBe(1);
  });
});
