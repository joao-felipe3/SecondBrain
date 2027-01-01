package br.secondbrain.app;

/** O que guardar e quando desistir de enviar, sem depender do Android, para ser testado sozinho. */
final class CaptureRules {

    /** O mesmo limite da Descarga no servidor. */
    static final int MAX_CHARS = 2000;

    private CaptureRules() {}

    enum Next {
        /** Chegou: sai da fila. */
        SENT,
        /** O servidor não aceitou este; os outros seguem, e ele fica para quando o app abrir de novo. */
        SKIP,
        /** Sem resposta: tenta mais tarde. */
        RETRY,
        /** A sessão acabou: só adianta depois de a pessoa entrar. */
        SIGN_IN,
    }

    /** Um navegador manda o título no assunto e o link no texto: os dois vão juntos, o título antes. */
    static String compose(String subject, String text) {
        String title = subject == null ? "" : subject.trim();
        String body = text == null ? "" : text.trim();
        String whole = title.isEmpty() || body.contains(title) ? body : body.isEmpty() ? title : title + "\n" + body;
        return whole;
    }

    static String clip(String text) {
        if (text.length() <= MAX_CHARS) return text;
        int end = MAX_CHARS - 1;
        // não parte um emoji ao meio
        if (Character.isHighSurrogate(text.charAt(end - 1))) end--;
        return text.substring(0, end) + "…";
    }

    static Next after(int status) {
        if (status >= 200 && status < 300) return Next.SENT;
        if (status == 401) return Next.SIGN_IN;
        if (status == 0 || status == 408 || status == 429 || status >= 500) return Next.RETRY;
        return Next.SKIP;
    }
}
