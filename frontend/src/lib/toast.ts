export type ToastData = { title: string; bookingId: string; qty: number };
// Ready for real-time use: call showToast() from any event source, such as a socket message.
export const showToast = (t: ToastData) => window.dispatchEvent(new CustomEvent<ToastData>("app-toast", { detail: t }));
