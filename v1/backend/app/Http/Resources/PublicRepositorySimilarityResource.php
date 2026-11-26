<?php

namespace App\Http\Resources;

use App\Services\PublicManuscriptAvailability;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PublicRepositorySimilarityResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $research = $this->resource['research'];
        $contentMetadata = $this->resource['content_checker_metadata'] ?? null;
        $evidenceCounts = null;
        if (is_array($contentMetadata)) {
            $evidenceCounts = ['exact' => 0, 'partial' => 0, 'semantic' => 0, 'weak' => 0, 'unmatched' => 0];
            foreach ($contentMetadata['paragraph_matches'] ?? [] as $match) {
                $classification = is_array($match) ? ($match['classification'] ?? null) : null;
                if (is_string($classification) && array_key_exists($classification, $evidenceCounts)) {
                    $evidenceCounts[$classification]++;
                }
            }
            $evidenceCounts['unmatched'] = max(0, (int) ($contentMetadata['eligible_uploaded_paragraphs'] ?? 0) - (int) ($contentMetadata['matched_uploaded_paragraphs'] ?? 0));
        }
        $institute = $research->institute ?? $research->academic_unit;
        if ($institute === null && is_string($research->institution_name) && str_starts_with($research->institution_name, 'Institute of ')) {
            $institute = $research->institution_name;
        }

        return [
            'id' => $research->id,
            'title' => $this->resource['research']->title,
            'abstract' => $this->resource['research']->abstract,
            'keywords' => $this->resource['research']->keywords,
            'publication_year' => $this->resource['research']->publication_year,
            'institution_name' => $this->resource['research']->institution_name,
            'institution_location' => $this->resource['research']->institution_location,
            'institute' => $institute,
            'degree_program' => $this->resource['research']->degree_program,
            'manuscript_date_label' => $this->resource['research']->manuscript_date_label,
            'abstract_provenance' => $this->resource['research']->abstract_provenance,
            'research_stage' => $this->resource['research']->research_stage,
            'has_downloadable_manuscript' => app(PublicManuscriptAvailability::class)
                ->hasAvailableFile($this->resource['research']),
            'authors' => PublicResearchAuthorResource::collection($this->resource['research']->authors),
            'sdgs' => SdgResource::collection($this->resource['research']->sdgs),
            'title_similarity_score' => $this->resource['title_similarity_score'],
            'title_similarity_percentage' => $this->resource['title_similarity_percentage'],
            'title_weight' => $this->resource['title_weight'],
            'title_weighted_contribution' => $this->resource['title_weighted_contribution'],
            'content_similarity_score' => $this->resource['content_similarity_score'],
            'content_similarity_percentage' => $this->resource['content_similarity_percentage'],
            'content_weight' => $this->resource['content_weight'],
            'content_weighted_contribution' => $this->resource['content_weighted_contribution'],
            'overall_similarity_score' => $this->resource['overall_similarity_score'],
            'overall_similarity_percentage' => $this->resource['overall_similarity_percentage'],
            'classification' => $this->resource['classification'],
            'overall_flagged' => $this->resource['overall_flagged'],
            'title_match_alert' => $this->resource['title_match_alert'],
            'adviser_review_required' => $this->resource['adviser_review_required'],
            'flag_reason' => $this->resource['flag_reason'],
            'algorithm_version' => $this->resource['algorithm_version'],
            'analyzed_at' => now()->toISOString(),
            'score_status' => $this->resource['score_status'],
            // Existing public consumers use query_* aliases; each points to the
            // same policy-calculated component/overall value.
            'query_title_similarity_score' => $this->resource['title_similarity_score'],
            'query_title_similarity_percentage' => $this->resource['title_similarity_percentage'],
            'query_content_similarity_score' => $this->resource['content_similarity_score'],
            'query_content_similarity_percentage' => $this->resource['content_similarity_percentage'],
            'query_similarity_score' => $this->resource['overall_similarity_score'],
            'query_similarity_percentage' => $this->resource['overall_similarity_percentage'],
            'matched_terms' => $this->resource['matched_terms'],
            'fasttext_support_score' => $this->resource['fasttext_support_score'],
            'content_checker' => is_array($contentMetadata) ? [
                'contract_version' => $contentMetadata['paragraph_contract_version'],
                'lexical_contribution' => $contentMetadata['lexical_contribution'],
                'semantic_contribution' => $contentMetadata['semantic_contribution'],
                'raw_semantic_cosine_maximum' => $contentMetadata['raw_semantic_cosine_maximum'] ?? null,
                'semantic_calibration_version' => $contentMetadata['semantic_calibration_version'] ?? null,
                'semantic_negative_baseline' => $contentMetadata['semantic_negative_baseline'] ?? null,
                'final_combined_score' => $this->resource['content_similarity_score'],
                'fasttext_availability' => $contentMetadata['fasttext_availability'],
                'total_extracted_paragraphs' => $contentMetadata['total_extracted_paragraphs'],
                'eligible_uploaded_paragraphs' => $contentMetadata['eligible_uploaded_paragraphs'],
                'accounted_uploaded_paragraphs' => $contentMetadata['accounted_uploaded_paragraphs'],
                'matched_uploaded_paragraphs' => $contentMetadata['matched_uploaded_paragraphs'],
                'evidence_counts' => $evidenceCounts,
                'diagnostics' => $this->resource['content_checker_diagnostics'] ?? null,
            ] : null,
        ];
    }
}
