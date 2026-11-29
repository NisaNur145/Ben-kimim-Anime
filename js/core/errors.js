// Kullanıcıya olduğu gibi gösterilebilecek hatalar.
// Diğer (beklenmeyen) hatalar ekrana genel bir mesajla yansır, ayrıntısı konsola gider.
export class UserError extends Error {
  constructor(message) {
    super(message);
    this.name = "UserError";
  }
}

export function toUserMessage(err, fallback = "Bir şeyler ters gitti, tekrar dene.") {
  if (err instanceof UserError) return err.message;
  console.error(err);
  return fallback;
}
