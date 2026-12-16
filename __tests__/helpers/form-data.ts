export function createFormData(entries: Record<string, string>) {
	const formData = new FormData();

	for (const [key, value] of Object.entries(entries)) {
		formData.append(key, value);
	}

	return formData;
}
