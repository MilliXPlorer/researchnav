<?php

namespace App\Http\Requests;

use App\Http\Requests\Concerns\RejectsUnknownFields;
use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class ContentComparisonSelectionRequest extends FormRequest
{
    use RejectsUnknownFields;

    public function authorize(): bool
    {
        $user = $this->attributes->get('current_user');

        return $user instanceof User
            && in_array($user->role, ['researcher', 'research-office'], true);
    }

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'candidate_id' => ['bail', 'required', 'integer', 'min:1'],
            'selection_token' => ['bail', 'required', 'string', 'regex:/\A[A-Za-z0-9_-]{43}\z/'],
            'selection_correlation' => ['bail', 'required', 'uuid'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(fn (Validator $validator) => $this->rejectUnknownFields($validator, [
            'candidate_id',
            'selection_token',
            'selection_correlation',
        ]));
    }
}
