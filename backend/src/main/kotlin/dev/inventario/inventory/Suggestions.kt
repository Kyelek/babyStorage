package dev.inventario.inventory

/** The lists a new inventory starts with. Every line can be removed. */
internal class Suggestion(val kind: SectionKind, val title: String, val lines: List<Pair<EntryGroup?, String>>)

private fun group(group: EntryGroup?, vararg names: String) = names.map { group to it }

internal val SUGGESTIONS = listOf(
    Suggestion(
        SectionKind.HOSPITAL,
        "Bolsa del hospital",
        group(
            EntryGroup.BABY,
            "Bodies", "Pijamas", "Gorrito y calcetines", "Manta o arrullo", "Muselinas",
            "Pañales de recién nacido", "Silla del coche",
        ) +
            group(EntryGroup.MOM, "Camisón que se abra por delante", "Sujetador de lactancia", "Compresas de posparto", "Neceser") +
            group(EntryGroup.PAPERS, "DNI y tarjeta sanitaria", "Plan de parto", "Informes del embarazo"),
    ),
    Suggestion(
        SectionKind.HOME,
        "Llegada a casa",
        group(
            null,
            "Cuna o minicuna", "Colchón y sábanas", "Cambiador", "Pañales", "Toallitas", "Bañera",
            "Termómetro de baño", "Termómetro", "Silla del coche", "Vigilabebés", "Crema del pañal",
        ),
    ),
)
