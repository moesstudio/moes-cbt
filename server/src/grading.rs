use crate::models::Question;
use std::collections::{BTreeSet, HashMap};

pub fn matches_target_class(target_class: &str, student_class: &str) -> bool {
    if target_class.trim().eq_ignore_ascii_case("semua") {
        return true;
    }
    let clean_student = student_class.trim().to_lowercase();
    target_class
        .split(',')
        .map(|c| c.trim().to_lowercase())
        .any(|c| c == clean_student)
}

pub fn normalize_multi_choice(raw: &str) -> String {
    let mut set = BTreeSet::new();
    for part in raw.split(',') {
        let clean = part.trim().to_uppercase();
        if !clean.is_empty() {
            set.insert(clean);
        }
    }
    set.into_iter().collect::<Vec<_>>().join(",")
}

pub struct GradeOutput {
    pub score: f64,
    pub correct_count: i64,
    pub total_questions: i64,
}

pub fn grade_attempt(
    questions: &[Question],
    answers: &HashMap<String, String>,
    manual_scores: &HashMap<String, f64>,
    include_manual: bool,
) -> GradeOutput {
    let mut total_weight = 0.0_f64;
    let mut earned_weight = 0.0_f64;
    let mut correct_count = 0_i64;

    for q in questions {
        let ans = answers.get(&q.id).map(|s| s.as_str()).unwrap_or("");
        if q.question_type == "essay" || q.question_type == "essay_no_input" {
            if !include_manual {
                continue;
            }
            total_weight += q.weight;
            let raw_manual = manual_scores.get(&q.id).copied().unwrap_or(0.0);
            let val = raw_manual.clamp(0.0, q.weight);
            earned_weight += val;
            if val >= q.weight && q.weight > 0.0 {
                correct_count += 1;
            }
            continue;
        }

        total_weight += q.weight;
        if q.question_type == "multiple_choice" {
            let stu = normalize_multi_choice(ans);
            let key = normalize_multi_choice(&q.correct_option);
            if !stu.is_empty() && stu == key {
                correct_count += 1;
                earned_weight += q.weight;
            }
        } else if q.question_type == "short_answer" {
            let stu = ans.trim().to_lowercase();
            let key = q.correct_option.trim().to_lowercase();
            if !stu.is_empty() && stu == key {
                correct_count += 1;
                earned_weight += q.weight;
            }
        } else {
            let stu = ans.trim().to_uppercase();
            let key = q.correct_option.trim().to_uppercase();
            if !stu.is_empty() && stu == key {
                correct_count += 1;
                earned_weight += q.weight;
            }
        }
    }

    let score = if total_weight > 0.0 {
        ((earned_weight / total_weight) * 10000.0).round() / 100.0
    } else {
        0.0
    };

    GradeOutput {
        score,
        correct_count,
        total_questions: questions.len() as i64,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn make_q(id: &str, qtype: &str, correct: &str, weight: f64) -> Question {
        Question {
            id: id.to_string(),
            exam_id: "ex1".to_string(),
            question_type: qtype.to_string(),
            question_text: "Q".to_string(),
            question_image_url: String::new(),
            option_a: "A".to_string(),
            option_b: "B".to_string(),
            option_c: "C".to_string(),
            option_d: "D".to_string(),
            option_e: "E".to_string(),
            option_a_image_url: String::new(),
            option_b_image_url: String::new(),
            option_c_image_url: String::new(),
            option_d_image_url: String::new(),
            option_e_image_url: String::new(),
            correct_option: correct.to_string(),
            weight,
            order_index: 1,
            created_at: String::new(),
        }
    }

    #[test]
    fn grades_single_multi_and_short_answer() {
        let qs = vec![
            make_q("q1", "single_choice", "A", 1.0),
            make_q("q2", "multiple_choice", "C,A", 2.0),
            make_q("q3", "short_answer", "Jakarta", 1.0),
            make_q("q4", "essay", "", 2.0),
        ];
        let mut ans = HashMap::new();
        ans.insert("q1".to_string(), "a".to_string());
        ans.insert("q2".to_string(), " a , c ".to_string());
        ans.insert("q3".to_string(), " jakarta ".to_string());
        ans.insert("q4".to_string(), "uraian siswa".to_string());

        let auto_only = grade_attempt(&qs, &ans, &HashMap::new(), false);
        assert_eq!(auto_only.score, 100.0);
        assert_eq!(auto_only.correct_count, 3);
        assert_eq!(auto_only.total_questions, 4);

        let mut manual = HashMap::new();
        manual.insert("q4".to_string(), 1.0);
        let with_essay = grade_attempt(&qs, &ans, &manual, true);
        // earned = 1 + 2 + 1 + 1 = 5 out of 6 => 83.33
        assert_eq!(with_essay.score, 83.33);
        assert_eq!(with_essay.correct_count, 3);
    }

    #[test]
    fn matches_target_class_filters() {
        assert!(matches_target_class("Semua", "X-1"));
        assert!(matches_target_class("X-1, X-2", "x-2"));
        assert!(!matches_target_class("X-1, X-2", "XI-1"));
    }
}
