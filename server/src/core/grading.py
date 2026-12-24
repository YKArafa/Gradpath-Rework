from typing import Any, Dict, Optional, Union
from server.shared.enums import GradeLetter, GradeWeight

GRADE_LETTER_TO_WEIGHT: Dict[str, float] = {
    GradeLetter.A_STAR.value: GradeWeight.A_STAR.value,   # 0.7
    GradeLetter.A.value: GradeWeight.A.value,             # 1.0
    GradeLetter.A_MINUS.value: GradeWeight.A_MINUS.value, # 1.3
    GradeLetter.B_PLUS.value: GradeWeight.B_PLUS.value,   # 1.7
    GradeLetter.B.value: GradeWeight.B.value,             # 2.0
    GradeLetter.B_MINUS.value: GradeWeight.B_MINUS.value, # 2.3
    GradeLetter.C_PLUS.value: GradeWeight.C_PLUS.value,   # 2.7
    GradeLetter.C.value: GradeWeight.C.value,             # 3.0
    GradeLetter.C_MINUS.value: GradeWeight.C_MINUS.value, # 3.3
    GradeLetter.D_PLUS.value: GradeWeight.D_PLUS.value,   # 3.7
    GradeLetter.D.value: GradeWeight.D.value,             # 4.0
    GradeLetter.F.value: GradeWeight.F.value,             # 5.0
    GradeLetter.ABS.value: GradeWeight.ABS.value,         # 5.0
    GradeLetter.FF.value: GradeWeight.FF.value,           # 5.0
}

GRADE_WEIGHT_TO_LETTER: Dict[float, str] = {
    0.7: GradeLetter.A_STAR.value,
    1.0: GradeLetter.A.value,
    1.3: GradeLetter.A_MINUS.value,
    1.6: GradeLetter.B_PLUS.value,  # legacy support for prompt example
    1.7: GradeLetter.B_PLUS.value,
    2.0: GradeLetter.B.value,
    2.3: GradeLetter.B_MINUS.value,
    2.7: GradeLetter.C_PLUS.value,
    3.0: GradeLetter.C.value,
    3.3: GradeLetter.C_MINUS.value,
    3.7: GradeLetter.D_PLUS.value,
    4.0: GradeLetter.D.value,
    5.0: GradeLetter.F.value,
}

VALID_GRADE_LETTERS = set(GRADE_LETTER_TO_WEIGHT.keys())


def is_valid_grade(grade: str) -> bool:
    """Checks whether a string represents a valid grade letter."""
    if not isinstance(grade, str):
        return False
    clean = grade.strip().upper().replace("+", "+")
    if clean in ("A+", "A_STAR"):
        return True
    return clean in VALID_GRADE_LETTERS


def normalize_grade(grade: Any) -> str:
    """
    Normalizes any grade input (string letter or numeric weight) into
    a standard GradeLetter string (e.g. 'A*', 'A', 'A-', 'B+').
    Empty string is returned as '' for unassigned/pending grades.
    Raises ValueError if the grade cannot be recognized.
    """
    if grade is None or (isinstance(grade, str) and not grade.strip()):
        return ""

    # If it's a GradeLetter enum
    if isinstance(grade, GradeLetter):
        return grade.value

    # If it's a numeric value (int or float)
    if isinstance(grade, (int, float)):
        val_float = round(float(grade), 1)
        if val_float in GRADE_WEIGHT_TO_LETTER:
            return GRADE_WEIGHT_TO_LETTER[val_float]
        # Find closest weight
        closest = min(GRADE_WEIGHT_TO_LETTER.keys(), key=lambda w: abs(w - val_float))
        return GRADE_WEIGHT_TO_LETTER[closest]

    if isinstance(grade, str):
        clean = grade.strip().upper()
        # Accept 'A+' as alias for 'A*'
        if clean in ("A+", "A_STAR"):
            return GradeLetter.A_STAR.value
        if clean in VALID_GRADE_LETTERS:
            return clean

        # Maybe string representation of float like "1.0" or "0.7"
        try:
            num = float(clean)
            return normalize_grade(num)
        except ValueError:
            pass

    valid_list = ", ".join(sorted(VALID_GRADE_LETTERS))
    raise ValueError(f"Invalid grade '{grade}'. Allowed grade letters: {valid_list}")


def grade_to_weight(grade: Any) -> float:
    """Converts a grade letter or grade object into its numerical weight."""
    norm = normalize_grade(grade)
    return GRADE_LETTER_TO_WEIGHT[norm]


__all__ = [
    "GradeLetter",
    "GradeWeight",
    "GRADE_LETTER_TO_WEIGHT",
    "GRADE_WEIGHT_TO_LETTER",
    "VALID_GRADE_LETTERS",
    "is_valid_grade",
    "normalize_grade",
    "grade_to_weight",
]
